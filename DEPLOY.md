# absinthe 角色站上线说明

这个版本已经改成真正网站架构：

- Vercel：托管网页和后台 API
- Supabase：保存图片、音乐、视频、评论、屏蔽词
- 管理密码：`753421`

## 1. 创建 Supabase 项目

1. 打开 https://supabase.com
2. 创建一个新项目
3. 进入项目的 SQL Editor
4. 复制 `supabase/schema.sql` 的全部内容并运行

运行后会创建：

- `media_items`：上传内容列表
- `comments`：留言
- `blocked_words`：屏蔽词
- `absinthe-media`：公开读取的媒体文件桶

## 2. 准备 Supabase 密钥

在 Supabase 项目里找到：

- Project URL
- anon public key
- service_role key

`service_role key` 只能放在 Vercel 环境变量里，不能写进网页代码。

## 3. 部署到 Vercel

1. 打开 https://vercel.com
2. 新建项目并导入这个文件夹/仓库
3. 添加这些环境变量：

```text
SUPABASE_URL=你的 Supabase Project URL
SUPABASE_ANON_KEY=你的 Supabase anon public key
SUPABASE_SERVICE_ROLE_KEY=你的 Supabase service_role key
SUPABASE_BUCKET=absinthe-media
ADMIN_PASSWORD=753421
```

4. 部署

部署成功后，Vercel 会给你一个真实网址。

## 4. 使用方式

- 访客页：`https://你的网址/`
- 管理员页：`https://你的网址/admin.html`

管理员页可以直接打开，但上传、删除、评论管理、屏蔽词保存等操作都需要输入管理密码 `753421`。

## 5. 重要说明

当前本地用 `file:///` 打开时，仍然会走浏览器本地存储，方便预览。
部署到 Vercel 后，会自动切换到云端 API，所有访客看到同一份内容。

视频会上传到 Supabase Storage。很大的视频可能受 Supabase 当前套餐的存储和流量限制。
