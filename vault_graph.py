"""Convert fenced web-plotter JSON blocks before Markdown rendering."""
import html
import json
import re

def render_graph_blocks(markdown):
    def replace(match):
        cfg = json.loads(match.group(1))
        if not isinstance(cfg, dict) or not isinstance(cfg.get("functions"), list):
            raise ValueError("web-plotter block requires a functions list")
        encoded = html.escape(json.dumps(cfg, ensure_ascii=False, allow_nan=False), quote=True)
        return '\n<div class="web-plotter" data-config="' + encoded + '"></div>\n'
    return re.sub(r'^\s*```web-plotter\s*\n(.*?)^\s*```[ \t]*$', replace, markdown, flags=re.M | re.S)

def asset_tags(prefix="assets/"):
    prefix = html.escape(prefix, quote=True)
    return ('<link rel="stylesheet" href="'+prefix+'web-plotter.css">\n'
            '<script defer src="https://cdnjs.cloudflare.com/ajax/libs/mathjs/11.8.0/math.js"></script>\n'
            '<script defer src="'+prefix+'web-plotter.js"></script>')
