"""Build the public reader from the last complete archive. Runs in GitHub Actions."""
import concurrent.futures
import datetime as dt
import html
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from urllib.parse import urlencode

ORIGIN = 'https://ashare-daily-desk.flukeyancy.chatgpt.site'
OUT = Path('site')


def get_json(url):
    data = subprocess.check_output(['curl', '--fail', '--silent', '--show-error', '--location',
                                    '--max-time', '22', '--retry', '1', url])
    return json.loads(data)


def read(name):
    return json.loads(Path(name).read_text())


def save(name, value):
    Path(name).write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n')


def issue_key(item):
    date, slot = item['date'], item['slot']
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', date) or slot not in ('am', 'pm'):
        raise ValueError('无效版次')
    dt.date.fromisoformat(date)
    return date, slot


def sync_archive(archive):
    known = {issue_key(row): row for row in archive}
    cursor, visited, available = None, set(), []
    while True:
        query = '?' + urlencode({'cursor':cursor}) if cursor else ''
        page = get_json(ORIGIN + '/api/editions' + query)
        if not isinstance(page['items'], list):
            raise ValueError('目录格式不正确')
        available.extend(page['items'])
        cursor = page.get('cursor')
        if not cursor:
            break
        if cursor in visited:
            raise ValueError('目录分页异常')
        visited.add(cursor)
    if not available:
        raise ValueError('公开目录为空')
    for row in available:
        date, slot = issue_key(row)
        if (date, slot) in known and not known[date, slot].get('preliminary'):
            continue
        edition = get_json(ORIGIN + '/api/issue?' + urlencode({'date':date,'slot':slot}))
        if issue_key(edition) != (date, slot) or not edition['title'] or not edition['sections'] or not edition['refs']:
            raise ValueError('正文与版次不符')
        known[date, slot] = edition
    return sorted(known.values(), key=issue_key, reverse=True)


def update_catalog():
    previous = read('catalog.json')
    lookup = {r[0]: r for r in previous}
    incoming = get_json('https://www.cninfo.com.cn/new/data/szse_stock.json')['stockList']
    rows = []
    for item in incoming:
        code = item['code']
        if item['category'] != 'A股' or not re.fullmatch(r'(?:[03648]\d{5}|92\d{4})', code):
            continue
        market = 'sh' if code.startswith('6') else ('bj' if code.startswith(('4','8','92')) else 'sz')
        rows.append([code,item['zwjc'],item.get('pinyin') or '',item['orgId'],market,lookup.get(code,['']*6)[5]])
    if len(rows) >= len(previous) * 0.9 and len({r[0] for r in rows}) == len(rows):
        save('catalog.json',rows)


def update_profiles(editions):
    profiles = read('profiles.json')
    codes = list(dict.fromkeys(code for e in editions[:10] for section in e['sections'] for code in section['stocks']))
    codes = list(dict.fromkeys(codes[:30] + list(profiles)[:15]))
    def refresh(code):
        try:
            row = get_json(ORIGIN + '/api/stock?code=' + code)
            if row.get('code') != code:
                return
            before = profiles.get(code, {})
            notices = row['notices'] if row['notices'].get('live') else before
            profiles[code] = {**notices,'live':False,'press':row.get('press') or before.get('press',[])}
        except (KeyError, ValueError, subprocess.SubprocessError):
            pass
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(refresh,codes))
    save('profiles.json',dict(sorted(profiles.items())))


def render():
    editions = sorted(read('archive.json'),key=issue_key,reverse=True)
    if not editions:
        raise ValueError('没有可发布的日报')
    OUT.mkdir(exist_ok=True)
    for name in ('app.js','style.css','reader.js','catalog.json','profiles.json'):
        shutil.copyfile(name,OUT / name)
    shell = Path('shell.html').read_text()
    def page(route, edition=None):
        directory = OUT / route
        directory.mkdir(parents=True,exist_ok=True)
        prefix = '../' * len(Path(route).parts) or './'
        body = shell.replace('href="/"','href="'+prefix+'"').replace('href="/','href="'+prefix)
        body = body.replace('<script defer src="/app.js">','<script defer src="'+prefix+'reader.js"></script><script defer src="'+prefix+'app.js">')
        body = body.replace('<link rel="icon" href="'+prefix+'mark.svg" type="image/svg+xml">','')
        if edition:
            title = html.escape(edition['title'])
            lead = html.escape(edition['lead'])
            section = ''.join('<section><h2>'+html.escape(s['title'])+'</h2><p>'+html.escape(s['body'])+'</p></section>' for s in edition['sections'])
            body = body.replace('每日股市 · A股日报</title>',title+'｜每日股市</title>').replace('每日股市 · A股盘前机会、盘后总结与个股查询',lead)
            body = body.replace('<p class="wait">正在读入日报…</p>','<article><p>'+edition['date']+' · '+('盘前机会' if edition['slot']=='am' else '盘后总结')+'</p><h1>'+title+'</h1><p>'+lead+'</p>'+section+'</article>')
        (directory / 'index.html').write_text(body)
    page('',editions[0])
    page('archive')
    page('stocks')
    for item in editions:
        date, slot = issue_key(item)
        route = 'issue/'+date+'/'+slot
        page(route,item)
        save(OUT / route / 'data.json',item)
    save(OUT/'editions.json',{'items':[{k:e[k] for k in ('date','slot','title')} for e in editions],'cursor':None})
    (OUT/'.nojekyll').touch()
    print('读者版已构建，共',len(editions),'期')


if __name__ == '__main__':
    if '--offline' not in sys.argv:
        try:
            archive = sync_archive(read('archive.json'))
        except (ValueError,KeyError,subprocess.SubprocessError) as error:
            if os.getenv('GITHUB_EVENT_NAME') in ('schedule','workflow_dispatch'):
                raise
            print('::warning::本次未取得完整目录，将发布已留存的日报。',error)
        else:
            save('archive.json',archive)
            update_profiles(archive)
            try:
                update_catalog()
            except (ValueError,KeyError,subprocess.SubprocessError):
                print('::warning::证券目录沿用上次快照')
    render()
