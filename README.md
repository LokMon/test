# Aave USD Stable Vault 实时看板

公开只读看板：Arbitrum One 上 StableVault `0x893cd19936e606b6beab03580af4518ec2bd0599` 的每日 / 累计有效存款地址、存入、已执行提款、净流入，以及风险监控（未匹配稳定币转出、代理升级、提款权限关闭、赎回限额下调）。

- 纯静态单页：浏览器直接读取公共 RPC（多节点自动切换），无需登录或钱包。
- `data/snapshot.json` 为预先补齐的历史快照；页面打开后从快照区块增量同步，结果缓存在本机 IndexedDB。
- 更新快照（可选，加快新访客首屏）：`node build-snapshot.mjs`（Node 22+）。

所有统计按 UTC 日期；口径详见页面底部「数据口径」。
