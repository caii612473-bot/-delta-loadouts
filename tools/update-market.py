#!/usr/bin/env python3
"""Refresh the static hourly price archive using public data. Python 3.10+, no key."""
import argparse
from contextlib import closing
import datetime as dt
from http.client import HTTPException, HTTPSConnection
import itertools
import json
import math
import os
from pathlib import Path
import re
import sys
import tempfile
import time
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / 'data' / 'market'
ZONE = dt.timezone(dt.timedelta(hours=8))
HOUR = dt.timedelta(hours=1)
GROUPS = {'珍藏': 'collectibles', '电子': 'electronics', '材料': 'materials',
          '消耗品': 'supplies', '钥匙卡': 'keys', '装备': 'gear'}
HEAD = 'Object.assign(window.DELTA_MARKET.series, '
TAIL = ');\n'
HOST = 'g.aitags.cn'
ENDPOINT = '/wp-admin/admin-ajax.php'


def load_js(path, prefix, suffix):
    text = path.read_text(encoding='utf-8')
    if not text.startswith(prefix) or not text.endswith(suffix):
        raise ValueError(f'{path} 文件格式不符')
    return json.loads(text[len(prefix):-len(suffix)])


def valid_price(value):
    return type(value) in (int, float) and math.isfinite(value) and 0 < value <= 10**10


def unpack(row):
    """The initial hour is inclusive. [price, n] stores n *observed* equal slots."""
    if not row:
        return {}
    start = dt.datetime.fromisoformat(row['start'])
    if start.utcoffset() != ZONE.utcoffset(None) or start.minute or start.second or start.microsecond:
        raise ValueError('起点必须是北京时间整点')
    result = {}
    index = 0
    for token in row['ticks']:
        price, count = token if isinstance(token, list) else (token, 1)
        if type(count) is not int or not 1 <= count <= 100000:
            raise ValueError('连续时段长度异常')
        if price is not None and not valid_price(price):
            raise ValueError('本地报价异常')
        for _ in range(count):
            if price is not None:
                result[start + index * HOUR] = price
            index += 1
    if not result or index != row['hours'] or len(result) != row['samples']:
        raise ValueError('原始样本数不符')
    return result


def pack(prices):
    start, end = min(prices), max(prices)
    hours = int((end - start) // HOUR) + 1
    ticks = []
    sequence = (prices.get(start + i * HOUR) for i in range(hours))
    for price, group in itertools.groupby(sequence):
        n = sum(1 for _ in group)
        ticks.append(price if n == 1 else [price, n])
    return dict(start=start.isoformat(timespec='minutes'), hours=hours, samples=len(prices), ticks=ticks)


def parse_response(raw, now):
    labels, values = raw['labels'], raw['values']
    if not isinstance(labels, list) or not isinstance(values, list) or not 1 <= len(labels) == len(values) <= 2200:
        raise ValueError('时间和价格列长度异常')
    samples = {}
    previous = None
    for stamp, price in zip(labels, values):
        if not isinstance(stamp, str) or not re.fullmatch(r'20\d{2}-\d{2}-\d{2} \d{2}:00', stamp):
            raise ValueError('来源时间格式异常')
        hour = dt.datetime.strptime(stamp, '%Y-%m-%d %H:%M').replace(tzinfo=ZONE)
        if hour > now or (previous and hour <= previous):
            raise ValueError('来源时间重复、倒序或在未来')
        previous = hour
        if price is None or (type(price) in (int, float) and price == 0):
            continue
        if not valid_price(price):
            raise ValueError('报价必须为有效正数')
        samples[hour] = price
    if not samples:
        raise ValueError('没有可合并的有效报价')
    return samples


def fetch(connection, item, days):
    params = urlencode(dict(action='dfp_api_series', name=item['name'], range=f'{days}d', agg='1h'))
    headers = {
        'User-Agent': 'Fenghuo-Price-Archive/1.0 (+https://github.com/caii612473-bot/-delta-loadouts)',
        'Accept': 'application/json'
    }
    for attempt in range(3):
        try:
            connection.request('GET', ENDPOINT + '?' + params, headers=headers)
            with connection.getresponse() as response:
                data = response.read(512001)
                if len(data) > 512000:
                    raise ValueError('来源响应过大')
                if response.status == 200:
                    return json.loads(data)
                if response.status not in (500, 502, 503, 504) or attempt == 2:
                    raise ValueError(f'HTTP {response.status}')
        except (OSError, HTTPException):
            if attempt == 2:
                raise
        connection.close()
        time.sleep(2 ** (attempt + 1))


def encode(rows):
    def compact(obj):
        return json.dumps(obj, ensure_ascii=False, allow_nan=False, separators=(',', ':'))
    return HEAD + '{\n' + ',\n'.join(f'  {compact(k)}: {compact(v)}' for k, v in rows.items()) + '\n}' + TAIL


def replace(path, data):
    with tempfile.NamedTemporaryFile('w', dir=path.parent, encoding='utf-8', delete=False) as tmp:
        tmp.write(data)
    os.chmod(tmp.name, 0o644)
    os.replace(tmp.name, path)


def main(connection):
    cli = argparse.ArgumentParser(description='合并国服公开的小时报价，保留旧数据和断档。')
    cli.add_argument('--from-dir', type=Path, help='从 <物品 ID>.json 读取已下载的原始时间序列')
    cli.add_argument('--item', action='append', help='仅刷新指定名称或 ID，可以重复指定')
    cli.add_argument('--days', type=int, choices=(7, 30, 90), help='指定请求天数，默认根据已有记录选择')
    cli.add_argument('--check', action='store_true', help='只检查已有数据，不发起网络请求')
    args = cli.parse_args()
    meta = load_js(FOLDER / 'items.js', 'window.DELTA_MARKET = ', ';\n')
    items = meta['items']
    if len(set(it['id'] for it in items)) != len(items) or len(set(it['name'] for it in items)) != len(items):
        raise ValueError('发现重复的物品名称或 ID')
    if args.item and set(args.item) - {value for it in items for value in (it['id'], it['name'])}:
        cli.error('物品名称或 ID 不在记录清单内')
    now = dt.datetime.now(ZONE)
    pending = []
    total = 0
    added = 0
    date_span = []
    for group, key in GROUPS.items():
        path = FOLDER / (key + '.js')
        rows = load_js(path, HEAD, TAIL) if path.exists() else {}
        out = {}
        for item in (it for it in items if it['group'] == group):
            ident, name = item['id'], item['name']
            if not re.fullmatch('[a-z0-9-]{1,32}', ident):
                raise ValueError('物品 ID 不符合要求')
            samples = unpack(rows.get(ident))
            if not args.check and (not args.item or ident in args.item or name in args.item):
                age = (now - max(samples)).days if samples else 90
                days = args.days or (7 if age < 6 else 30 if age < 29 else 90)
                try:
                    if args.from_dir:
                        raw = json.loads((args.from_dir / (ident + '.json')).read_text(encoding='utf-8'))
                    else:
                        time.sleep(0.85)
                        raw = fetch(connection, item, days)
                    more = parse_response(raw, dt.datetime.now(ZONE))
                    if samples and max(more) < max(samples):
                        raise ValueError('来源数据比档案更旧')
                except Exception as error:
                    raise RuntimeError(f'读取 {name} 失败，保留原档案。{error}') from error
                # A repeated hour can receive a revised upstream value. Missing rows
                # never erase known prices, and an identical response is a no-op.
                added += len(more.keys() - samples.keys())
                samples.update(more)
            if not samples or max(samples) > dt.datetime.now(ZONE):
                raise ValueError(f'{name} 样本缺失或日期不正确')
            out[ident] = pack(samples)
            if unpack(out[ident]) != samples:
                raise ValueError(f'{name} 编码后数据不符')
            total += len(samples)
            date_span.append(max(samples))
        if not rows.keys() <= out.keys():
            raise ValueError('旧档案含清单以外的物品，请检查清单后再更新')
        if args.check and out != rows:
            raise ValueError(f'{path} 存在多余记录或编码异常')
        if out != rows:
            pending.append((path, encode(out)))
    if len(date_span) != len(items):
        raise ValueError('物品分类不正确')
    # Do not change any group until all responses pass validation.
    if not args.check:
        for path, data in pending:
            replace(path, data)
    print(f'共 {len(items)} 件物品，{total:,} 个小时报价，新增 {added:,} 个样本。')
    print('各物品最新时间范围', min(date_span).isoformat(), '到', max(date_span).isoformat())


if __name__ == '__main__':
    try:
        # One TLS connection for the batch, with a delay between successive items.
        with closing(HTTPSConnection(HOST, timeout=20)) as client:
            main(client)
    except (ValueError, KeyError, RuntimeError, OSError) as error:
        sys.exit(str(error))
