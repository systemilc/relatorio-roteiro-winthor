<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# GERADOR DE RELATÓRIOS ROTEIRO WINTHOR

Sistema para análise e geração de relatórios de vendas com autenticação de usuários.

## Características

- 📊 Análise de dados de vendas e roteiros
- 🔐 Sistema de autenticação com usuário e senha
- 👥 Painel administrativo para gerenciar usuários
- 📁 Banco de dados SQLite integrado
- 📱 Interface responsiva com Tailwind CSS
- ⚡ API Express com JWT

## Requisitos

- Node.js (v16 ou superior)
- npm

## Instalação

1. Instale as dependências:
   ```bash
   npm install
   ```

2. Configure as variáveis de ambiente criando um arquivo `.env` na raiz do projeto:
   ```bash
   PORT=3004
   JWT_SECRET=seu-segredo-muito-seguro-change-me
   VITE_API_URL=http://localhost:3004
   ```

## Execução

### Modo desenvolvimento (servidor + app juntos)
```bash
npm run dev:full
```

Isso iniciará:
- Servidor backend na porta 3004
- Aplicação frontend na porta 3003

### Modo desenvolvimento separado

Terminal 1 - Servidor:
```bash
npm run server
```

Terminal 2 - Frontend:
```bash
npm run dev
```

## Acesso Inicial

**Usuário padrão (criado automaticamente na primeira execução):**
- Usuário: `admin`
- Senha: `admin123`

⚠️ **IMPORTANTE:** Altere a senha do admin assim que possível!

## Funcionalidades

### Login
- Acesso ao sistema com usuário e senha
- Sessão mantida com JWT

### Painel Admin (para administradores)
- Criar novos usuários
- Editar usuários existentes
- Deletar usuários
- Trocar senha de usuários
- Designar novos administradores

### Análise de Dados
- Upload de planilhas (Excel/CSV)
- Processamento de dados de vendas
- Geração de relatórios
- Exportação em Excel

## Estrutura do Projeto

```
├── server.ts              # Backend Express com SQLite
├── src/
│   ├── App.tsx           # Componente principal com autenticação
│   ├── components/
│   │   ├── Login.tsx     # Tela de login
│   │   ├── Admin.tsx     # Painel administrativo
│   │   └── ErrorBoundary.tsx
│   ├── lib/
│   │   └── utils.ts
│   ├── main.tsx
│   └── index.css
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── users.db              # Banco de dados SQLite (criado automaticamente)
```

## Banco de Dados

O sistema usa SQLite para armazenar usuários. O banco é criado automaticamente na primeira execução:

- **Arquivo:** `users.db`
- **Tabela:** `users`
- **Campos:** id, username, password (hash), isAdmin, createdAt, updatedAt

## Segurança

- Senhas são criptografadas com bcryptjs
- Autenticação via JWT (JSON Web Tokens)
- Tokens expiram em 7 dias
- Admin padrão deve ter senha alterada

## Variáveis de Ambiente

- `PORT` - Porta do servidor (padrão: 3004)
- `JWT_SECRET` - Chave secreta para JWT (mude em produção!)
- `VITE_API_URL` - URL da API para o frontend (padrão: http://localhost:3004)

## Troubleshooting

### Erro de conexão com servidor
Certifique-se que:
1. O servidor está rodando em http://localhost:3004
2. A variável `VITE_API_URL` está configurada corretamente
3. Não há firewall bloqueando a porta 3004

### Erro ao fazer login
- Verifique credenciais (usuário e senha)
- Limpe o cache do navegador se tiver um token antigo
- Verifique o console do navegador para mensagens de erro

### Erro ao criar usuário no Admin
- Certifique-se de que o usuário não já existe
- Verifique se você é administrador
- Tente criar com um nome de usuário diferente

## View your app in AI Studio

https://ai.studio/apps/eab0e9d7-0a39-4122-ae31-c644d5ddad76

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev:full`
