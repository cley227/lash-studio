# Ana Lash Studio

Site de agendamento para estúdio de cílios, com painel administrativo próprio, feito para rodar **100% grátis** na Cloudflare Pages.

**Site publicado:** <https://lash-studio-doj.pages.dev>  
**Painel:** <https://lash-studio-doj.pages.dev/admin>

- Site público em português, responsivo e otimizado para celular.
- Agendamento online: serviço → data → horário → dados da cliente.
- Painel em `/admin` protegido por senha para confirmar horários, editar textos, preços, cores, fotos, depoimentos e horários.
- Fotos do portfólio enviadas pelo painel, com compressão automática no navegador.
- Notificações opcionais por Telegram e pelo navegador.
- Banco de dados D1 e imagens em KV, ambos com plano gratuito.
- Subdomínio grátis `seu-projeto.pages.dev` — sem cartão de crédito.

---

## 1. O que já está pronto

- Layout completo do site (hero, serviços, galeria, sobre, depoimentos, agendamento, contato, rodapé e WhatsApp flutuante).
- Layout completo do painel (visão geral, agendamentos, serviços, galeria, depoimentos, conteúdo, horários e configurações).
- Backend em Cloudflare Pages Functions:
  - Login com sessão em cookie `HttpOnly`, limite de tentativas e senha com hash PBKDF2.
  - Cálculo de horários livres com duração do serviço, intervalo de limpeza, antecedência mínima e bloqueios.
  - Proteção contra dois agendamentos no mesmo horário.
  - Upload de imagens para KV e entrega em `/api/img/...` com cache.
  - Notificação de novo pedido por Telegram (opcional).
- Conteúdo inicial de demonstração com 5 serviços, 8 fotos e 3 depoimentos.

> As fotos atuais são de demonstração (Pexels) e devem ser trocadas pelas fotos reais do estúdio pelo painel.

---

## 2. Rodar no computador

Pré-requisitos: **Node.js 20 ou superior** e npm.

```powershell
cd lash-studio
npm install
npm run dev
```

Se o PowerShell bloquear o `npm.ps1` por política de execução, use:

```powershell
npm.cmd run dev
```

Ou diretamente:

```powershell
npx.cmd wrangler pages dev public --port 8788
```

Abra **http://127.0.0.1:8788**.

### Acesso local ao painel

- Endereço: **http://127.0.0.1:8788/admin**
- Senha local: **lash2026demo**

Essa senha fica em `.dev.vars`, usada apenas no ambiente local. Ela **não** é publicada no site.

Para testar o banco do zero, pare o servidor e apague a pasta `.wrangler`; na próxima execução as tabelas e o conteúdo inicial são recriados.

---

## 3. Estrutura do projeto

```
lash-studio/
├── public/                  # site estático (Cloudflare Pages)
│   ├── index.html           # site público
│   ├── admin/               # painel (HTML, CSS e JS modular)
│   ├── css/site.css
│   ├── js/site.js
│   ├── images/              # fotos de demonstração
│   ├── _headers             # cabeçalhos de segurança e cache
│   └── robots.txt
├── functions/
│   ├── api/[[path]].js      # toda a API do site e do painel
│   └── _lib/                # banco, autenticação, agenda, validação…
├── wrangler.toml            # apenas para o ambiente local
├── .dev.vars                # senha local (não versionar)
└── package.json
```

Não há etapa de build: o conteúdo de `public/` é servido diretamente.

---

## 4. Publicar grátis — GitHub + Cloudflare Pages

O GitHub guarda o código. A Cloudflare Pages hospeda o site e executa as funções. O banco D1 e as imagens (KV) também ficam na Cloudflare.

### 4.1. Criar o repositório no GitHub

1. Crie um repositório **vazio** em <https://github.com/new> chamado `lash-studio`. Não marque README, `.gitignore` nem licença.
2. No terminal, dentro da pasta do projeto:

```powershell
git init
git add .
git commit -m "Site e painel do Lash Studio"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/lash-studio.git
git push -u origin main
```

> Se o projeto já tiver um commit, pule `git init` e `git commit`; ajuste apenas o `git remote`.

### 4.2. Criar a conta na Cloudflare

1. Acesse <https://dash.cloudflare.com/sign-up> e crie uma conta gratuita.
2. Não é necessário adicionar domínio nem cartão de crédito.
3. O plano **Free** permite uso comercial.

### 4.3. Criar o banco D1

No painel da Cloudflare:

1. Vá em **Storage & Databases → D1 SQL Database → Create**.
2. Nome: `lash-studio-db`.
3. Localização: deixe a padrão ou escolha a mais próxima do Brasil.
4. Clique em **Create**.

Não é preciso rodar SQL manualmente: o site cria as tabelas e o conteúdo inicial no primeiro acesso.

### 4.4. Criar o armazenamento de imagens (KV)

1. Vá em **Storage & Databases → KV → Create namespace**.
2. Nome: `lash-studio-media`.
3. Clique em **Create**.

O KV foi escolhido no lugar do R2 porque o plano gratuito do R2 exige cartão de crédito; o KV não exige.

### 4.5. Criar o projeto no Pages

1. Vá em **Workers & Pages → Create → Pages → Connect to Git**.
2. Autorize o GitHub e selecione o repositório `lash-studio`.
3. Configurações do build:
   - **Project name:** `lash-studio` (neste projeto, o endereço ficou `https://lash-studio-doj.pages.dev`; se o nome já estiver em uso, escolha outro).
   - **Production branch:** `main`.
   - **Framework preset:** `None`.
   - **Build command:** deixe **vazio**.
   - **Build output directory:** `public`.
   - **Root directory:** deixe `/` (ou `lash-studio`, se o repositório tiver uma pasta acima).
4. Clique em **Save and Deploy**.

O primeiro deploy pode terminar com erro na API porque o banco ainda não está conectado. Isso é normal; configure os passos abaixo e faça um novo deploy.

### 4.6. Conectar o banco e o KV ao projeto

No projeto do Pages, abra **Settings → Bindings** e adicione, em **Production** (repita em Preview se quiser testar antes):

| Tipo | Nome da variável | Valor |
| --- | --- | --- |
| D1 database | `DB` | `lash-studio-db` |
| KV namespace | `MEDIA` | `lash-studio-media` |

Os nomes `DB` e `MEDIA` são obrigatórios — são os usados pelo código.

### 4.7. Definir a senha do painel

Ainda em **Settings → Variables and Secrets**:

1. Clique em **Add**.
2. Tipo: **Secret**.
3. Nome: `ADMIN_PASSWORD`.
4. Valor: uma senha forte, com pelo menos 8 caracteres. **Não use** `lash2026demo` no site publicado.
5. Salve em **Production** (e em Preview, se estiver usando).

> `ADMIN_PASSWORD` é usada para criar o administrador **na primeira inicialização**. Depois disso, troque a senha pelo próprio painel em **Configurações → Senha de acesso**. Alterar o secret depois não muda a senha já criada.

### 4.8. Publicar novamente

1. Vá em **Deployments** e clique em **Retry deployment** (ou faça um novo commit/push).
2. Aguarde o status **Success**.
3. Abra `https://lash-studio-doj.pages.dev`.
4. Abra `https://lash-studio-doj.pages.dev/admin` e entre com a senha definida em `ADMIN_PASSWORD`.

Também é possível publicar direto da pasta do projeto, sem passar pelo GitHub:

```powershell
npm run deploy
```

No primeiro acesso, o D1 é inicializado automaticamente com as tabelas, os serviços, a galeria e os depoimentos de exemplo.

### 4.9. Testar o fluxo completo

1. No site, faça um agendamento de teste.
2. No painel, confirme que o pedido aparece em **Agendamentos**.
3. Confirme o horário, conclua ou exclua o teste.
4. Envie uma foto real em **Galeria** e confira no site.
5. Altere o WhatsApp em **Conteúdo do site → Marca e identidade**.

---

## 5. Como usar o painel

### Visão geral
Mostra pedidos pendentes, atendimentos do dia, agendamentos do mês e atalhos.

### Agendamentos
- Filtre por status, período ou busca por nome/telefone/código.
- Clique em um agendamento para ver os detalhes.
- Altere o status para **Pendente**, **Confirmado**, **Concluído** ou **Cancelado**.
- Use o botão do WhatsApp para falar com a cliente.
- **Novo agendamento** permite cadastrar um horário manualmente, inclusive encaixes.
- **Exportar** baixa um CSV para abrir no Excel/Google Sheets.

### Serviços
Crie, edite, ative/desative, reordene e exclua serviços. O preço é digitado em reais (ex.: `250,00`) e a duração em minutos.

### Galeria
Arraste várias fotos ou clique para escolher. O navegador reduz e converte para WebP antes de enviar. Depois você pode:
- editar a legenda (salva automaticamente);
- reordenar;
- ocultar do site sem excluir;
- excluir definitivamente.

### Depoimentos
Cadastre nome, serviço, avaliação de 1 a 5 estrelas e o texto. Use apenas depoimentos reais e autorizados.

### Conteúdo do site
Edita tudo que aparece no site:
- nome da marca, complemento, frase, WhatsApp, Instagram, e-mail;
- cores principal e de destaque;
- logotipo, foto principal e foto da seção “Sobre”;
- textos do hero, sobre, galeria, depoimentos, contato, agendamento, rodapé e SEO;
- destaques e números do studio.

As mudanças aparecem no site imediatamente após **Salvar alterações**.

### Horários
- Dias e horários de atendimento.
- Intervalo entre horários (ex.: 30 min).
- Intervalo de limpeza entre clientes.
- Antecedência mínima para agendar.
- Quantos dias de agenda ficam abertos.
- Fuso horário.
- Bloqueios de dia inteiro ou de um período (férias, feriados, cursos).

### Configurações
- Trocar a senha do painel.
- Ativar notificações no navegador.
- Configurar Telegram.
- Copiar o endereço do painel.

---

## 6. Notificações no Telegram (opcional e grátis)

1. No Telegram, fale com **@BotFather** e envie `/newbot`.
2. Escolha um nome e um usuário para o bot.
3. Copie o **token** gerado.
4. Envie qualquer mensagem para o seu bot.
5. Fale com **@userinfobot** para descobrir o seu **Chat ID**.
6. No painel, abra **Configurações → Notificações pelo Telegram**, cole o token e o Chat ID.
7. Clique em **Salvar integração** e depois em **Enviar teste**.

A partir daí, cada novo pedido de agendamento chega no Telegram.

---

## 7. Atualizações e backup

### Atualizar o site com Git
Se o projeto estiver conectado ao GitHub no Cloudflare Pages, cada `git push` na branch `main` gera um novo deploy automático.

```powershell
git add .
git commit -m "Atualiza textos e fotos"
git push
```

### Atualizar o site manualmente
Se estiver usando deploy direto pela linha de comando:

```powershell
npm run deploy
```

### Backup do banco
Instale o Wrangler (já está no projeto) e rode, na pasta do projeto:

```powershell
npx wrangler d1 export lash-studio-db --remote --output backup-lash.sql
```

O arquivo `.sql` guarda serviços, agendamentos, depoimentos e configurações. As imagens ficam no KV e não entram nesse arquivo; para guardá-las, baixe as fotos pelo próprio site/painel.

### Backup das imagens
As fotos enviadas ficam no KV. Uma cópia local das melhores fotos também é uma boa prática.

---

## 8. Limites do plano gratuito (referência)

Os limites podem mudar; consulte a Cloudflare antes de projetos grandes.

- **Pages:** hospedagem e banda gratuitas, 500 builds por mês.
- **Functions:** cerca de 100 mil requisições por dia no plano Free.
- **D1:** 5 GB de armazenamento, 5 milhões de linhas lidas/dia e 100 mil linhas escritas/dia.
- **KV:** 1 GB de armazenamento, 100 mil leituras/dia, 1 mil escritas/dia.

Para um estúdio pequeno, com dezenas de acessos e agendamentos por dia, esses limites são bem folgados. As fotos são comprimidas automaticamente antes do upload.

---

## 9. Segurança

- O painel inteiro exige login; a sessão fica em cookie `HttpOnly` e expira em 7 dias.
- A senha é armazenada com hash PBKDF2 e salt aleatório.
- Login: no máximo 8 tentativas a cada 15 minutos por IP.
- Agendamentos públicos: no máximo 8 tentativas por hora por IP.
- O painel não é indexado pelo Google (`robots.txt` e cabeçalho `X-Robots-Tag`).
- Nunca publique `.dev.vars` nem a senha no GitHub. O arquivo já está no `.gitignore`.

---

## 10. Solução de problemas

**“O banco de dados do site ainda não foi configurado.”**
O binding `DB` não existe ou está com outro nome. Confira em **Settings → Bindings**.

**Login retorna “Painel ainda não configurado”.**
A variável `ADMIN_PASSWORD` não foi definida. Adicione como secret e faça um novo deploy.

**“Senha incorreta” mesmo com a senha certa.**
A senha do site publicado é a que está em `ADMIN_PASSWORD`, não a senha local `lash2026demo`.

**A foto não aparece.**
Confira se o binding `MEDIA` está como KV e se o nome é exatamente `MEDIA`. Imagens grandes são reduzidas pelo navegador antes do envio.

**“Muitas tentativas de login”.**
Aguarde 15 minutos. O limite é de 8 tentativas por IP.

**Mudei o conteúdo, mas o site continua igual.**
Atualize a página com `Ctrl + F5`. O painel salva imediatamente no banco.

**Esqueci a senha do painel.**
No painel da Cloudflare, abra o banco D1 e execute:

```sql
DELETE FROM admin WHERE id = 1;
DELETE FROM sessions;
```

Faça um novo deploy e o administrador será recriado com o valor atual de `ADMIN_PASSWORD`. Isso encerra todas as sessões abertas, mas não apaga agendamentos, fotos, serviços ou textos.

**Quero recomeçar o banco local.**
Pare o servidor, apague a pasta `.wrangler` e rode `npm run dev` novamente.

---

## 11. Personalização avançada

- Cores e textos: pelo painel, sem mexer no código.
- Fontes: Google Fonts `Cormorant Garamond` e `Jost`, carregadas em `public/index.html` e `public/admin/index.html`.
- Conteúdo inicial: `functions/_lib/seed.js`.
- Regras de agenda: `functions/_lib/schedule.js`.
- Validação e sanitização: `functions/_lib/validate.js`.
- Rotas da API: `functions/api/[[path]].js`.
- Estilos do site: `public/css/site.css`.
- Estilos do painel: `public/admin/css/admin.css`.

### API principal

| Método | Rota | Uso |
| --- | --- | --- |
| GET | `/api/site` | Conteúdo, serviços, galeria e depoimentos |
| GET | `/api/availability?service_id=&date=` | Horários livres |
| POST | `/api/bookings` | Criar pedido de agendamento |
| GET | `/api/img/:key` | Servir imagem do KV |
| POST | `/api/admin/login` | Login do painel |
| GET | `/api/admin/overview` | Dados da visão geral |
| GET/POST | `/api/admin/bookings` | Listar/criar agendamentos |
| PATCH/DELETE | `/api/admin/bookings/:id` | Atualizar/excluir |
| GET/POST | `/api/admin/services` | Listar/criar serviços |
| PUT/DELETE | `/api/admin/services/:id` | Editar/excluir |
| GET/POST | `/api/admin/gallery` | Listar/enviar fotos |
| PATCH/DELETE | `/api/admin/gallery/:id` | Editar/excluir fotos |
| GET/POST | `/api/admin/testimonials` | Listar/criar depoimentos |
| PUT/DELETE | `/api/admin/testimonials/:id` | Editar/excluir |
| GET/PUT | `/api/admin/content` | Ler/salvar conteúdo |
| GET/PUT | `/api/admin/schedule` | Ler/salvar horários |
| GET/POST | `/api/admin/blocks` | Listar/criar bloqueios |
| DELETE | `/api/admin/blocks/:id` | Remover bloqueio |
| POST | `/api/admin/password` | Trocar senha |
| GET/PUT | `/api/admin/settings` | Configurações do Telegram |
| POST | `/api/admin/media` | Upload de imagens do site |

---

## 12. Créditos

- Fotos de demonstração: [Pexels](https://www.pexels.com/).
- Fontes: Google Fonts (Cormorant Garamond e Jost).
- Hospedagem, banco e armazenamento: Cloudflare Pages, D1 e KV.

Feito para o **Ana Lash Studio**. Personalize os textos e as fotos no painel para deixar o site com a sua identidade.
