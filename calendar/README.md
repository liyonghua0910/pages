# 日序 · 个人日历

日历支持按月查看、按日添加多条事件、修改日期和备注、标记重要事件和删除事件。页面在数据库确认写入后显示保存结果。重新打开页面、切回浏览器窗口或点击「刷新事件」时，会读取云端的最新记录。

## 在 GitHub Pages 启用云端保存

1. 在自己的 Supabase 项目中打开 SQL Editor，执行一次 [schema.sql](./schema.sql)。它会创建事件表并启用行级安全策略，每个账号只能访问自己的行。
2. 在 Authentication → Users 创建日历使用者的邮箱账号，设置密码并确认邮箱。个人使用时，可以在 Authentication 设置中关闭公开注册。
3. 在 [config.js](./config.js) 填入该项目的 HTTPS Project URL 和 Publishable key（以 `sb_publishable_` 开头）。该文件会随网页公开，仅使用发布密钥。将此配置提交到 GitHub Pages 的发布分支。
4. 打开发布地址下的 `/calendar/`（本仓库默认地址为 [liyonghua0910.github.io/pages/calendar/](https://liyonghua0910.github.io/pages/calendar/)），用上一步创建的账号登录。

[Supabase 的发布密钥说明](https://supabase.com/docs/guides/getting-started/api-keys) · [行级安全说明](https://supabase.com/docs/guides/database/postgres/row-level-security)

## 验收持久保存

1. 添加一条事件，等页面显示「已保存到云端」。
2. 用无痕窗口打开相同地址，登录同一邮箱账号，检查同一天的事件。
3. 用另一个账号登录，检查该事件只出现在创建它的账号中。

清除浏览器站点数据会清掉登录状态。同一账号重新登录后，即可从数据库读取已保存的事件。

## 本地预览

在仓库根目录运行 `python3 -m http.server 8000`，打开 `http://localhost:8000/calendar/`。配置留空时会显示可编辑的演示日历，刷新页面会重置示例数据。配置了 Supabase 时，本地预览可使用该项目的邮箱账号和真实事件数据。
