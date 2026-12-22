# 安裝步驟

在專案根目錄執行。

## 1. 放檔案

- `SPEC.md` 放到 `docs/SPEC.md`
- `CLAUDE.md` 放到專案根目錄
- `.claude/agents/` 整個資料夾放到專案根目錄

## 2. 安裝 MCP

```bash
# 瀏覽器操作與截圖，讓 ui-reviewer 能實際看畫面
claude mcp add --scope project playwright -- npx @playwright/mcp@latest --device "iPhone 15"

# 最新套件文件，會引導登入並產生 API key
npx ctx7 setup --claude
```

Supabase 先建好一個「開發用」專案，到專案設定複製 Project ref，換掉下面的 `你的PROJECT_REF`：

```bash
claude mcp add --scope project --transport http supabase "https://mcp.supabase.com/mcp?project_ref=你的PROJECT_REF&features=database,docs,debugging,development"
```

然後在終端機執行 `claude`，輸入 `/mcp`，選 supabase，按 Authenticate 登入。

## 3. 確認

在 Claude Code 輸入：

```
/mcp      確認 playwright、context7、supabase 都是 connected
/agents   確認看得到三個 reviewer
```

## 4. 開工指令

```
請讀 CLAUDE.md 和 docs/SPEC.md。
先做 M0：建立設計系統與 /design 頁面。
照 CLAUDE.md 的工作循環，完成後呼叫三個 reviewer 審查，最多三輪，再把結果和截圖路徑回報給我。
```
