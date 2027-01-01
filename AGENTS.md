# 开发约定

供人和智能体共同遵守。产品是什么、怎么运行、当前边界，见 [README](README.md)。

## 红线

- 真实达人名单、报价、链接、凭证、治理输入输出、带数据的 HTML 和浏览器存储快照，不进仓库，也不放进 `web/` 或 `dist/`。测试和示例只用合成数据。
- issue、PR、提交信息和文档只写脱敏汇总，不写个人信息、客户项目名或逐行价格。
- 授权未核实、已过期或已撤回的记录，不评分、不导出。不为通过测试或方便演示放宽这条。
- 推断不当事实：旧 ID 不当作 UID，历史价不当作当期报价，题材标签不当作已验证能力。
- 界面如实标明演示数据和模拟行为，不声称已接入尚未接入的平台。

## 代码在哪里

依赖只能向下，`npm run architecture` 会检查：

| 位置 | 职责 |
| --- | --- |
| `src/domain/` | 业务规则与演示数据：入围、评分、寻人、组合、授权、导入。纯 TypeScript，不依赖界面和第三方包 |
| `src/operations/` | 每一种改动项目的操作，和给助手用的查询。每项写明输入、需要的角色、助手能做到哪一步。网页、接口和 MCP 工具共用同一份 |
| `src/server/` | 存储、登录与权限、后台寻人、MCP 和 pi 助手。网页只通过接口使用它 |
| `web/state/` | 页面状态。修改项目一律经过 `act`：演示模式在本页执行，服务端模式由 `remote.ts` 交给接口 |
| `web/shared/` | 各页面共用的元素、表单和弹窗 |
| `web/tasks`、`film`、`lineup`、`projects`、`people`、`client`、`knowledge`、`intake`、`assistant` | 各部分的页面和弹窗，不直接修改项目 |
| `web/shell/` | 外壳、导航、地址，以及弹窗的总入口 |
| `tokens/` | 颜色、字体、间距、圆角和尺寸的唯一来源，生成 `web/shared/tokens.css` |
| `web/art/` | 图片源文件，由代码引用。`dist/` 是构建产物，不提交 |
| `scripts/` | 离线治理与核查工具，不联网、不回写源表 |
| `tests/` | 规则与操作测试；`tests/browser/` 是真实浏览器流程 |

## 改之前先读

| 改动涉及 | 先读 |
| --- | --- |
| 授权、导入、导出、撤权 | [治理与授权](docs/governance.md) |
| 任何看得见的东西 | [设计规则](docs/design.md)。改值只改 `tokens/tokens.json`，再运行 `npm run design:build` |
| 接口、后台任务、助手、MCP | [服务端与助手](docs/server.md) |
| 优先复询、历史档案处理 | [91 条复核](docs/followup-91.md) |
| 真实平台、服务端、生产化 | [项目 Issues](https://github.com/ronhuafeng/darenshow/issues) 和[实施方案](docs/implementation-plan.pdf) |

## 怎么改

- 先看有没有相关的 issue、分支或未提交的改动。别人留下的不动。
- 只改要求的范围。要去掉或挪走现有功能，先确认。
- 新增改动项目的操作，写在 `src/operations/`，网页和 MCP 就都能用。核实、确认、对外沟通、授权和提额标为 `never`，只能由人做。
- 在产生问题的地方修，同一条规则只实现一次。
- 行为变了，同时更新对应测试和说明它的文档。每个事实只写在一处，其他地方链接过去。
- 计划、决策和进度写在 issue 里，不新增到仓库。

## 检查

```sh
npm run check
npm run build && npm run test:browser   # 改了界面时
```

CI 在每个 PR 和 `main` 的推送上运行同样的检查。失败时修原因，不跳过测试，也不放宽断言。

改了界面，还要在本地打开，走完受影响的流程，看过宽屏和手机宽度，并说明哪些没有试。
