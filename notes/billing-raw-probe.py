import json
import sys

sys.path.insert(0, r"C:\Users\zh180\AppData\Roaming\AutoClaw-official\accounts\4a043ce8c459c233aa8fcce2d3a8baf8652da87b2dd24614f914022bdcbae337\runtime\pi-resources\revisions\475afbc17f92f6f3\skills\autoclaw-billing\scripts")

from autoclaw_pay_client import AutoClawPayClient, ClientConfig

out = {}
try:
    client = AutoClawPayClient(ClientConfig())
    out["raw_subscribe_info"] = client.raw_subscribe_info()
except Exception as exc:
    out["subscribe_error"] = f"{type(exc).__name__}: {exc}"
try:
    client = AutoClawPayClient(ClientConfig())
    out["raw_member_list"] = client.raw_member_list()
except Exception as exc:
    out["member_error"] = f"{type(exc).__name__}: {exc}"

with open(r"D:\D\deepseek-harness-2026-11-14-21-23-03\notes\raw-billing.json", "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2, default=str)
print("written")
