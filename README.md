# Ykuá Pirá — Nexora Acuicultura

Plataforma web de participação por cotas em tanques de peixes da Fazenda Ykuá Pirá (Paraguai).

## Configuração de Ambiente Firebase

### 1. AI Studio (desenvolvimento padrão)
Quando a variável `VITE_FIREBASE_PROJECT_ID` **não** está definida, o front-end carrega automaticamente as credenciais e o `firestoreDatabaseId` do arquivo `firebase-applet-config.json`.

### 2. Produção (projeto próprio, ex.: `ykua-pira`)
Para apontar o front-end para outro projeto Firebase em produção (com banco `(default)`), crie um arquivo `.env.production` (ou configure as variáveis no provedor de CI/build) com base no `.env.example`:

```env
VITE_FIREBASE_API_KEY="..."
VITE_FIREBASE_AUTH_DOMAIN="ykua-pira.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="ykua-pira"
VITE_FIREBASE_STORAGE_BUCKET="ykua-pira.firebasestorage.app"
VITE_FIREBASE_MESSAGING_SENDER_ID="..."
VITE_FIREBASE_APP_ID="..."
VITE_FIRESTORE_DATABASE_ID="(default)"
```

### 3. Cloud Functions (`functions/`)
- `functions/src/firebaseAdmin.ts` usa `initializeApp()` sem parâmetros, assumindo automaticamente o projeto Firebase em que a função foi publicada (`firebase use ykua-pira`).
- O banco Firestore padrão das Functions é `(default)`, podendo ser sobrescrito via variável de ambiente `FIRESTORE_DATABASE_ID`.
- A URL pública de retorno do checkout Pagopar utiliza a origem da requisição ou, como fallback, `settings/global.publicSiteUrl` ou o parâmetro `PUBLIC_SITE_URL` (`defineString('PUBLIC_SITE_URL')`).
- Configure os segredos da Pagopar antes do deploy:

```bash
firebase functions:secrets:set PAGOPAR_PUBLIC_KEY
firebase functions:secrets:set PAGOPAR_PRIVATE_KEY
```

### 4. Build e Deploy
```bash
npm run build
npm --prefix functions run build
firebase deploy --only functions,firestore,storage,hosting
```
