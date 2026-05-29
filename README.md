# すやすや日記 — デプロイ手順

## 前提
- Node.js 18以上がインストール済み
- Firebase CLIインストール済み（`npm install -g firebase-tools`）
- Firebaseプロジェクト作成済み（futari-jikanと同じでもOK、新規でも可）

---

## 手順

### 1. 依存パッケージのインストール
```bash
npm install
```

### 2. .fireabaserc のプロジェクトIDを設定
`.firebaserc` を開いて `YOUR_FIREBASE_PROJECT_ID` を実際のプロジェクトIDに書き換える。

```json
{
  "projects": {
    "default": "your-actual-project-id"
  }
}
```

> Firebase Console → プロジェクトの設定 → 「プロジェクトID」で確認できます

### 3. ビルド
```bash
npm run build
```

### 4. Firebaseにログイン（未ログインの場合）
```bash
firebase login
```

### 5. デプロイ
```bash
firebase deploy --only hosting
```

デプロイ完了後に表示されるURL（例: `https://your-project-id.web.app`）でアクセスできます。

---

## ローカルで動作確認したい場合
```bash
npm run dev
```
→ `http://localhost:5173` で起動します。

## PWAとしてiPhoneのホーム画面に追加する方法
1. Safariでアプリを開く
2. 共有ボタン →「ホーム画面に追加」
3. 「すやすや」という名前でアイコンが追加されます
