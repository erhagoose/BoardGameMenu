"""Build a compact index from the downloaded Kaggle archive. See README."""
import csv, io, json, gzip, sys, zipfile, pathlib
from collections import defaultdict

base = pathlib.Path(__file__).parent
archive = zipfile.ZipFile(sys.argv[1])
def rows(name):
    return csv.DictReader(io.TextIOWrapper(archive.open(name+'.csv'),encoding='utf-8-sig'))
def number(value):
    return int(float(value or 0))
cats = defaultdict(set)
for row in rows('b_game_category'):
    cats[row['id_bgg']].add(int(row['id_category']))
coop = {row['id_bgg'] for row in rows('b_game_mechanic') if row['id_mechanic']=='2023'}
def category(key,weight):
    cat = cats[key]
    if cat & {1039,1040,1033}:return '推理'
    if key in coop:return '合作'
    if cat & {1030,1027,1025,1032}:return '聚会'
    if cat & {1009,1028}:return '抽象'
    if cat & {1041,1094}:return '家庭'
    if cat & {1019,1021,1015,1086,1029} or weight>=2.6:return '策略'
    if 1002 in cat:return '卡牌'
    if cat & {1022,1010,1024}:return '冒险'
    return '家庭' if weight and weight<=2 else '其他'
data=[]
for row in rows('game'):
    if row['game_type']!='boardgame': continue
    key=row['id_bgg']
    data.append([number(row['usersrated']),int(key),row['name_game'],number(row['yearpublished']),
        number(row['min_player']),number(row['max_player']),number(row['minplaytime']),number(row['maxplaytime'] or row['playingtime']),
        category(key,float(row['averageweight'] or 0)),row['image_url'].removeprefix('https://cf.geekdo-images.com/')])
data.sort(reverse=True)
with gzip.open(base/'games.json.gz','wt',encoding='utf8') as file:
    json.dump([r[1:] for r in data], file, ensure_ascii=False,separators=(',',':'))
print(len(data))
