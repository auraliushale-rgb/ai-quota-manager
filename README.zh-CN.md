# AI 配额管理

[English](README.md) | [简体中文](README.zh-CN.md)

一套可重复使用的 **Agent Skill 与零第三方依赖 Node.js 参考程序包**，用于设计 AI 应用的 Token 权益、用量核算及管理员配额控制。接入应用提供自己的用户、套餐、模型适配器及数据库。程序包不包含生产凭证、真实价格、接口地址或用户数据。

## 功能

- 独立配置日、月配额周期：每个周期从首次正数实际结算开始；默认 24 与 720 小时。这是经过时间窗口，并非自然日/自然月或滑动窗口求和。
- 幂等的预留 → 结算 / 取消生命周期；参考实现中每个用户只能有一个未完成预留。
- 用户套餐权益、账户自定义额度、明确的无限额度权限、重置及升级语义，以及独立于模型供应商的 Token 预算。
- 使用整数计算含缓存输入的供应商费用估算；用量日志和供应商实际账单分离。

## 安装 Skill

在目标项目根目录运行：

```bash
git clone https://github.com/auraliushale-rgb/ai-quota-manager.git
mkdir -p .agents/skills
cp -R ai-quota-manager/ai-quota-manager .agents/skills/
```

如需全局安装，将包含 SKILL.md 的**内层**文件夹放入 `~/.agents/skills/`。在 Codex 中调用 `$ai-quota-manager`，或按其他兼容助手的方法导入 Skill 文件夹。

## 使用参考运行时

需要 Node.js 20 或以上。

```bash
npm install github:auraliushale-rgb/ai-quota-manager
```

```js
const { QuotaLedger, estimateCost } = require('ai-quota-manager');
const ledger = new QuotaLedger({
  plans: {
    free: { daily: 1000, monthly: 10000 },
    plus: { daily: 4000, monthly: 25000 },
    pro: { daily: 12000, monthly: 75000 }
  }
});
ledger.setAccount('example-user', { tier: 'free' });
ledger.reserve('example-user', 'request-001', 500);
ledger.settle('example-user', 'request-001', 240);
console.log(ledger.status('example-user'));
```

以上数值均为虚构示例，不代表真实套餐。预留将请求编号、用户及估算 Token 上限绑定。只有新预留返回 `admitted: true` 才可发起供应商调用，重复请求不会放行。结算只记录一次实际用量，即使预留时限已过也能进行核对。仅在确认供应商未扣费时取消预留。

`estimateCost` 使用归一化的供应商用量（缓存输入是总输入的子集；若推理 Token 已计入输出，则属于输出子集）及调用方提供的每百万 Token 整数纳米货币单位价格。结果是 BigInt 类型的纳米货币单位费用估算，而非发票或供应商余额。将货币种类、供应商及价格版本与估算值一同保存。

## 生产集成

参考账本是**单进程内存实现**，不能作为生产环境唯一的额度控制。实际部署需要持久化事务、不可变的核算记录、服务端鉴权、唯一请求编号、预留核对、明确配置的额度及可信供应商用量。

详见 [Skill](ai-quota-manager/SKILL.md)、[额度语义](ai-quota-manager/references/quota-semantics.md)、[持久化约定](ai-quota-manager/references/persistence.md) 和 [供应商用量与计价](ai-quota-manager/references/provider-accounting.md)。若供应商结果不明确，请保留待核对状态，而不是不安全地释放额度。

## 测试

```bash
npm test
```

测试仅使用虚构身份、时间和价格，覆盖独立周期过期、预留/结算/取消、重复请求编号、过期预留、自定义额度、升级重置及计价。测试不能证明分布式数据库并发安全；需另行进行并发集成测试。

## 许可证

[MIT](LICENSE)。供应商集成及应用专属策略由接入应用负责。
