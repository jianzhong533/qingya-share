#!/usr/bin/env python3
"""FaceFit MCP 客户端（手机侧 Streamable HTTP）。
用法：
  python3 tools/facefit_mcp.py list
  python3 tools/facefit_mcp.py call load_reference_image '{"path":"/sdcard/..."}'
  python3 tools/facefit_mcp.py call auto_fit '{"reg":0.01,"vertex_refine":true}'
  python3 tools/facefit_mcp.py call render_view '{"path":"/sdcard/Download/青崖问道美术/facefit/fit.png"}'
  python3 tools/facefit_mcp.py raw resources/list
说明：服务在手机上监听 10.135.61.93:8082，但 uvicorn 校验 Host，必须带 Host: 127.0.0.1:8082
（直接访问 IP 会 421 Misdirected Request）；本脚本已处理。无第三方依赖。
"""
import json, sys, urllib.request, urllib.error
URL = 'http://10.135.61.93:8082/mcp'
HOST = '127.0.0.1:8082'
def post(obj, sid=None):
    data = json.dumps(obj).encode()
    h = {'Host': HOST, 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream', 'Content-Length': str(len(data))}
    if sid: h['Mcp-Session-Id'] = sid
    req = urllib.request.Request(URL, data=data, headers=h, method='POST')
    try:
        r = urllib.request.urlopen(req, timeout=600)
        return r.status, dict(r.headers), r.read().decode('utf-8', 'ignore')
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read().decode('utf-8', 'ignore')
def session():
    st, h, b = post({"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"qingya","version":"1.0"}}})
    sid = h.get('mcp-session-id') or h.get('Mcp-Session-Id')
    post({"jsonrpc":"2.0","method":"notifications/initialized"}, sid)
    return sid, b
def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'list'
    sid, _ = session()
    if cmd == 'list':
        st, h, b = post({"jsonrpc":"2.0","id":2,"method":"tools/list"}, sid)
        j = json.loads(b)
        for t in j['result']['tools']:
            print('-', t['name'], '::', (t.get('description') or '').split('\n')[0][:120])
    elif cmd == 'call':
        name = sys.argv[2]; args = json.loads(sys.argv[3]) if len(sys.argv) > 3 else {}
        st, h, b = post({"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":name,"arguments":args}}, sid)
        j = json.loads(b) if b.startswith('{') else {}
        res = j.get('result', {})
        txt = '\n'.join(c.get('text','') for c in res.get('content', []) if c.get('type') == 'text')
        print(('ERROR: ' if res.get('isError') else 'OK: ') + (txt or b)[:4000])
    else:
        st, h, b = post({"jsonrpc":"2.0","id":9,"method":cmd,"params":{}}, sid)
        print(st, b[:2000])
if __name__ == '__main__':
    main()
