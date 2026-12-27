# Aave USD Stable Vault 实时看板

公开只读看板：Arbitrum One 上 StableVault `0x893cd19936e606b6beab03580af4518ec2bd0599` 的每日 / 累计有效存款地址、存入、已执行提款、净流入，以及风险监控（未匹配稳定币转出、代理升级、提款权限关闭、赎回限额下调）。

- 纯静态单页：浏览器直接读取公共 RPC（多节点自动切换），无需登录或钱包。
- `.github/workflows/refresh.yml` 约每 10 分钟运行一次 `build-site.mjs`：从线上快照增量同步，把看板数据写进 `index.html`，再发布到 GitHub Pages。页面打开即有数据，随后浏览器在后台补齐最新区块，结果缓存在本机 IndexedDB。
- 仓库里的 `data/snapshot.json` 是备用起点，每月自动提交一次（公开仓库 60 天无活动会被 GitHub 停掉定时任务）。
- 本地构建：`node build-site.mjs`（Node 22+），产物在 `_site/`。

所有统计按 UTC 日期；口径详见页面底部「数据口径」。
