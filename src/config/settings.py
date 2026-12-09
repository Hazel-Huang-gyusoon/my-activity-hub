"""サイト設定"""

from pathlib import Path

# パス設定
PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
DATA_DIR = PROJECT_ROOT / "data"
EVENTS_DIR = DATA_DIR / "events"
TEMPLATES_DIR = Path(__file__).resolve().parent.parent / "templates"
ASSETS_DIR = PROJECT_ROOT / "assets"
OUTPUT_DIR = PROJECT_ROOT / "output"

# サイト設定
SITE_NAME = "My Activity Hub"
SITE_TITLE = "My Activity Hub"
SITE_DESCRIPTION = "国际竞赛、峰会、志愿者与打工度假活动聚合"

# 末尾不要加 "/"：模板里都用 f"{SITE_URL}/path" 这种拼接方式，
# 多一个斜杠会变成 "//path"，OGP 抓取时可能判定为无效 URL。
SITE_URL = "https://hazel-huang-gyusoon.github.io/my-activity-hub"

# OG画像の絶対URL（例: "https://.../images/og-image.png"）。空なら og:image を出さない。
SITE_OG_IMAGE = ""