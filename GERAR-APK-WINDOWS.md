# Como gerar o APK no Windows — Passo a Passo

## O que voce vai instalar (tudo gratuito)
1. Node.js
2. Android Studio
3. JDK 17

Tempo estimado: 40-60 minutos (maior parte e download/instalacao)

---

## ETAPA 1 — Instalar o Node.js

1. Acesse: https://nodejs.org
2. Clique no botao verde **"LTS"** (versao recomendada)
3. Baixe e instale normalmente (Next, Next, Finish)
4. Abra o **Prompt de Comando** (Win + R, digite `cmd`, Enter)
5. Digite: `node --version`
6. Deve aparecer algo como: `v20.x.x` — se aparecer, esta ok!

---

## ETAPA 2 — Instalar o JDK 17

O Android Studio precisa do Java para compilar o APK.

1. Acesse: https://adoptium.net
2. Selecione: **Temurin 17 (LTS)**
3. Baixe o instalador para Windows (.msi)
4. Instale normalmente
5. No Prompt de Comando, teste: `java --version`
6. Deve aparecer: `openjdk 17.x.x`

---

## ETAPA 3 — Instalar o Android Studio

1. Acesse: https://developer.android.com/studio
2. Clique em **"Download Android Studio"**
3. Execute o instalador baixado
4. Na instalacao, mantenha tudo marcado (incluindo Android Virtual Device)
5. Clique em Next ate o fim
6. Ao abrir o Android Studio pela primeira vez:
   - Clique em **"Next"** nas telas iniciais
   - Escolha **"Standard"** quando perguntar o tipo de instalacao
   - Aceite as licencas e clique **"Finish"**
   - Aguarde baixar os SDKs (pode demorar 10-20 min)

### Configurar a variavel ANDROID_HOME:
1. Abra o menu Iniciar e busque por **"Variaveis de ambiente"**
2. Clique em **"Editar variaveis de ambiente do sistema"**
3. Clique em **"Variaveis de Ambiente..."**
4. Em "Variaveis do sistema", clique em **"Novo"**
5. Nome: `ANDROID_HOME`
6. Valor: `C:\Users\SEU_USUARIO\AppData\Local\Android\Sdk`
   (substitua SEU_USUARIO pelo seu usuario do Windows)
7. Clique OK
8. Encontre a variavel **Path**, clique em **Editar**
9. Clique em **Novo** e adicione: `%ANDROID_HOME%\platform-tools`
10. Clique OK em tudo
11. **Feche e reabra o Prompt de Comando**

---

## ETAPA 4 — Preparar o projeto

1. Descompacte o ZIP `minha-agenda-apk.zip` em uma pasta, por exemplo:
   `C:\projetos\minha-agenda`

2. Abra o **Prompt de Comando** e navegue ate a pasta:
   ```
   cd C:\projetos\minha-agenda
   ```

3. Instale as dependencias:
   ```
   npm install
   ```
   (aguarde, pode demorar 2-3 minutos)

4. Gere o build do React:
   ```
   npm run build
   ```

5. Adicione a plataforma Android:
   ```
   npx cap add android
   ```

6. Sincronize os arquivos:
   ```
   npx cap sync
   ```

---

## ETAPA 5 — Abrir no Android Studio e gerar o APK

1. Abra o projeto Android no Android Studio:
   ```
   npx cap open android
   ```
   (isso abre o Android Studio automaticamente com o projeto)

2. Aguarde o Android Studio indexar o projeto (barra de progresso no rodape)
   Pode demorar 3-5 minutos na primeira vez.

3. Quando terminar, va em:
   **Build > Build Bundle(s) / APK(s) > Build APK(s)**

4. Aguarde compilar (1-3 minutos)

5. Quando terminar, aparece uma notificacao no canto inferior direito:
   **"Build successful"** com um link **"locate"** — clique nele

6. O APK estara em:
   `android\app\build\outputs\apk\debug\app-debug.apk`

---

## ETAPA 6 — Instalar o APK no celular

### No celular Android:
1. Va em **Configuracoes > Seguranca** (ou Privacidade)
2. Ative **"Fontes desconhecidas"** ou **"Instalar apps desconhecidos"**
   (em alguns celulares e em Configuracoes > Apps > menu > Acesso especial)

### Transferir o APK:
**Opcao A — Cabo USB:**
1. Conecte o celular ao PC com cabo USB
2. No celular, escolha **"Transferencia de arquivos"**
3. Copie o arquivo `app-debug.apk` para o celular
4. No celular, abra o gerenciador de arquivos, encontre o APK e toque para instalar

**Opcao B — WhatsApp/Email:**
1. Envie o arquivo `app-debug.apk` para si mesmo pelo WhatsApp ou email
2. Abra no celular e instale

**Opcao C — Google Drive:**
1. Faca upload do APK para o Google Drive
2. No celular, abra o Drive, baixe o APK e instale

---

## Problemas comuns

**"npm nao e reconhecido"**
Node.js nao foi instalado corretamente. Reinstale e reinicie o Prompt de Comando.

**"ANDROID_HOME nao encontrado"**
Verifique o caminho do SDK. Abra o Android Studio > Settings > Android SDK
e copie o caminho mostrado em "Android SDK Location".

**"Gradle build failed"**
Clique em **File > Sync Project with Gradle Files** no Android Studio e tente novamente.

**"App nao instala no celular"**
Certifique-se de ter ativado "Fontes desconhecidas" nas configuracoes do celular.

---

## Para atualizar o app no futuro

Sempre que quiser uma nova versao:
```
npm run build
npx cap sync
```
Depois gere o APK novamente no Android Studio.

---

## Resumo dos comandos

```
npm install
npm run build
npx cap add android    (so na primeira vez)
npx cap sync
npx cap open android   (abre o Android Studio)
```
No Android Studio: Build > Build APK(s)
