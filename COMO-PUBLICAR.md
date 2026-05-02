# Como publicar o app no Vercel

## O que voce vai precisar
- Conta no GitHub (gratuita): https://github.com
- Conta no Vercel (gratuita): https://vercel.com
- Node.js instalado no computador: https://nodejs.org (versao LTS)

---

## PASSO 1 — Preparar os arquivos

Descompacte o arquivo ZIP que voce baixou.
Voce vai ter uma pasta chamada `minha-agenda` com esta estrutura:

```
minha-agenda/
  public/
    index.html
    manifest.json
  src/
    App.jsx
    index.js
  package.json
  vercel.json
  .gitignore
```

---

## PASSO 2 — Criar repositorio no GitHub

1. Acesse https://github.com e faca login (ou crie uma conta)
2. Clique no botao verde **"New"** (canto superior esquerdo)
3. Nome do repositorio: `minha-agenda`
4. Deixe como **Public** ou **Private** (sua escolha)
5. Clique em **"Create repository"**

---

## PASSO 3 — Subir o codigo para o GitHub

Abra o Terminal (Mac/Linux) ou Prompt de Comando (Windows) dentro da pasta `minha-agenda` e rode:

```bash
git init
git add .
git commit -m "Primeiro commit - Minha Agenda"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/minha-agenda.git
git push -u origin main
```

Substitua `SEU_USUARIO` pelo seu usuario do GitHub.

---

## PASSO 4 — Publicar no Vercel

1. Acesse https://vercel.com e faca login com sua conta GitHub
2. Clique em **"Add New Project"**
3. Clique em **"Import"** ao lado do repositorio `minha-agenda`
4. Deixe todas as configuracoes como estao (Vercel detecta automaticamente)
5. Clique em **"Deploy"**
6. Aguarde 1-2 minutos...
7. Pronto! Voce recebe uma URL como: `https://minha-agenda-xxxx.vercel.app`

---

## PASSO 5 — Instalar como app no celular

### iPhone (Safari):
1. Abra a URL no Safari
2. Toque no icone de Compartilhar (quadrado com seta)
3. Role para baixo e toque em **"Adicionar a Tela de Inicio"**
4. Toque em **"Adicionar"**

### Android (Chrome):
1. Abra a URL no Chrome
2. Toque nos 3 pontinhos (menu)
3. Toque em **"Adicionar a tela inicial"**
4. Toque em **"Adicionar"**

O app aparece como icone na sua tela inicial, abre em tela cheia!

---

## Duvidas comuns

**"Nao tenho Node.js instalado"**
Baixe em https://nodejs.org — escolha a versao LTS e instale normalmente.

**"Erro ao fazer git push"**
O GitHub pode pedir autenticacao. Use um Personal Access Token:
Configuracoes do GitHub > Developer Settings > Personal Access Tokens > Tokens (classic) > Generate new token

**"Como atualizar o app depois?"**
Qualquer alteracao que voce fizer e fizer `git push`, o Vercel redeploya automaticamente em segundos.

---

## Resumo rapido

GitHub (codigo) → Vercel (hospedagem) → URL publica → Salvar como app no celular
