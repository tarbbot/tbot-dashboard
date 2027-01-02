# 💎 Portfolio Dashboard (TypeScript)

Dashboard interativo e moderno para visualização de portfólio de investimentos com gráficos em tempo real, desenvolvido em TypeScript.

## 🚀 Características

- 📊 Múltiplos gráficos interativos (Área, Pizza, Barras, Círculos Concêntricos)
- 🔍 Sistema de busca inteligente com sugestões
- 🎨 Design moderno com gradientes vibrantes e animações
- 📱 Interface responsiva
- ⚡ Performance otimizada com React
- 🌈 Paleta de cores vibrante (#FF006E, #8338EC, #3A86FF, #06FFA5)
- 💪 Totalmente tipado com TypeScript

## 📦 Tecnologias

- React 18
- TypeScript 5.3
- Gráficos próprios em SVG e CSS (`src/components/charts`), sem biblioteca externa
- React Scripts

## 🛠️ Instalação

### Pré-requisitos

- Node.js (versão 14 ou superior)
- npm ou yarn

### Passos

1. **Extraia o projeto**
   ```bash
   unzip portfolio-dashboard.zip
   cd portfolio-dashboard-project
   ```

2. **Instale as dependências**
   ```bash
   npm install
   ```
   ou
   ```bash
   yarn install
   ```

3. **Inicie o servidor de desenvolvimento**
   ```bash
   npm start
   ```
   ou
   ```bash
   yarn start
   ```

4. **Abra no navegador**
   
   O projeto será aberto automaticamente em [http://localhost:3000](http://localhost:3000)

## 📝 Scripts Disponíveis

- `npm start` - Inicia o servidor de desenvolvimento
- `npm run build` - Cria a versão de produção otimizada
- `npm test` - Executa os testes
- `npm run eject` - Ejeta as configurações (irreversível)

## 📁 Estrutura do Projeto

```
portfolio-dashboard-project/
├── public/
│   └── index.html              # HTML principal
├── src/
│   ├── App.tsx                 # Componente App principal
│   ├── index.tsx               # Entry point
│   ├── index.css               # Estilos globais
│   ├── react-app-env.d.ts      # Declarações de tipos
│   └── PortfolioDashboard.tsx  # Dashboard completo
├── .gitignore                  # Arquivos ignorados pelo Git
├── package.json                # Dependências e scripts
├── tsconfig.json               # Configuração do TypeScript
└── README.md                   # Documentação
```

## 🌐 Deploy

### Vercel (Recomendado)

1. Instale o Vercel CLI:
   ```bash
   npm install -g vercel
   ```

2. Execute o deploy:
   ```bash
   vercel
   ```

### Netlify

1. Crie o build de produção:
   ```bash
   npm run build
   ```

2. Faça deploy da pasta `build/` no Netlify

### GitHub Pages

1. Instale gh-pages:
   ```bash
   npm install --save-dev gh-pages
   ```

2. Adicione ao package.json:
   ```json
   "homepage": "https://seu-usuario.github.io/portfolio-dashboard",
   "scripts": {
     "predeploy": "npm run build",
     "deploy": "gh-pages -d build"
   }
   ```

3. Execute:
   ```bash
   npm run deploy
   ```

## 📊 Componentes Principais

### Cards de Métricas
- Valor Total do Portfolio
- Lucro Realizado
- Quantidade de Ativos
- Performance Anual

### Gráficos
- **Crescimento Patrimonial** - Gráfico de área com comparação ao benchmark
- **Distribuição por Setor** - Gráfico de pizza interativo
- **Composição em Camadas** - Círculos concêntricos estilo Kinvo
- **Performance Comparativa** - Gráfico de barras
- **Volume por Ativo** - Gráfico de barras por ação

### Funcionalidades
- Busca inteligente de componentes
- Tooltips interativos que acompanham o mouse
- Animações suaves com pulse effect
- Tema dark moderno

## 🎨 Personalização

### Alterar Cores

Edite o arquivo `src/PortfolioDashboard.tsx` e modifique a constante `VIVID_COLORS`:

```typescript
const VIVID_COLORS = ['#FF006E', '#FF4495', '#8338EC', '#3A86FF', '#06FFA5', '#FFBE0B'];
```

### Adicionar Dados Reais

Substitua os dados mockados pelas suas APIs reais:

```typescript
// Linha ~56 - portfolioAssets
const portfolioAssets = [
  // Seus dados aqui
];
```

### Criar Tipos Customizados

Adicione seus tipos em `src/types.ts`:

```typescript
export interface Asset {
  symbol: string;
  name: string;
  quantity: number;
  avgPrice: number;
  currentPrice: number;
  sector: string;
  dayChange: number;
}
```

## 💡 Vantagens do TypeScript

- ✅ **Type Safety**: Detecção de erros em tempo de desenvolvimento
- ✅ **IntelliSense**: Autocompletar e sugestões inteligentes
- ✅ **Refatoração**: Mais segura e eficiente
- ✅ **Documentação**: Tipos servem como documentação
- ✅ **Escalabilidade**: Facilita manutenção de projetos grandes

## 📱 Responsividade

O dashboard está otimizado para:
- Desktop (1920x1080+)
- Laptop (1366x768+)
- Tablet (768x1024+)
- Mobile (adaptar conforme necessário)

## 🐛 Troubleshooting

### Erro ao instalar dependências
```bash
rm -rf node_modules package-lock.json
npm install
```

### Erros de tipagem
```bash
# Reinstale os tipos
npm install --save-dev @types/react @types/react-dom
```

### Porta 3000 já está em uso
```bash
PORT=3001 npm start
```

## 📄 Licença

Este projeto está sob a licença MIT.

## 👨‍💻 Autor

Desenvolvido com 💜 para visualização de portfólios de investimento.

---

**Dica:** Para melhor performance, sempre faça o build de produção antes do deploy:
```bash
npm run build
```

O TypeScript garante código mais robusto e manutenível! 🚀

## Acesso

O dashboard só é servido a quem entrou em https://znit.io. A verificação roda no Netlify antes de qualquer arquivo (`netlify/edge-functions/gate.js`), então precisa de deploy pelo Git ou pela CLI: arrastar a pasta `build/` publicaria o site sem ela.

- Variável `SESSION_SECRET` no Netlify, com o mesmo valor do site da landing. Sem ela, ninguém entra.
- A cada página aberta e a cada consulta de dados, o site pergunta a `https://znit.io/api/session` se a pessoa ainda tem acesso e qual é o perfil dela (`netlify/lib/session.js`, resposta reaproveitada por 20 segundos). A landing precisa estar publicada antes do dashboard.
- **Meu Perfil** e **Configurações** abrem pelo menu da pessoa, no topo. Trocar a senha e sair dos outros aparelhos passa por `/api/me`. As preferências ficam no navegador (`src/lib/prefs.ts`).
- Admins veem a página **Usuários** e abrem novos experimentos. Membros veem o resto. O servidor confere o perfil, não só a tela.
- `/logout` encerra a sessão nos dois sites.
- Testes: `npm run test:gate`. Em `npm start` não há verificação.

## Execução ao vivo

A página **Execução** mostra o que o robô está fazendo na Binance, como o `tbot-testnet-dashboard`, e permite descartar o experimento atual e abrir outro. Preço, livro e candles vêm direto da Binance, no navegador. Saldos, ordens e experimentos vêm de `/api/live/*` (`netlify/edge-functions/live.js`), que confere a sessão e repassa para `serverless-live-execution-api`, no repositório `tbot-lambda-collection`.

- Variáveis no Netlify, escopo Functions: `LIVE_API_URL` e `LIVE_API_KEY`. Sem elas, a página avisa que a execução não está conectada.
- O **Dashboard** usa a mesma API (`GET /api/live/portfolio`, `src/lib/account.ts`): valor, resultado, composição, volume e histórico diário saem da corretora. Só quando ela não responde entram os dados de exemplo de `src/data/portfolio.ts`, com a etiqueta "Mockado" em cada bloco.
- **Portfolio** usa a mesma leitura. O custo médio por dia vem da API (`average`).
- **Preço efetivo**, em Analytics (`effectivePrice` em `src/lib/analytics.ts`): preço inicial menos o ganho do robô por BTC do início. Cai quando o robô ganha em relação a ficar parado.
- **Relatórios** separa cada fechamento (`closings`) em efeito do preço e efeito do robô: o primeiro é o saldo do fechamento anterior vezes a mudança de preço, o segundo é o resto.
- **Mercados** lê o mercado real direto da Binance, sem chave (`src/lib/market.ts`), também quando a conta é da testnet.
- O setor de cada moeda vem de uma lista nossa (`src/data/sectors.ts`), porque a Binance não informa.
- Ordens, saldos e execuções chegam por WebSocket, direto da Binance para o navegador. A API só assina o pedido (`GET /stream`), que vence em 10 segundos e não serve para operar. Se o WebSocket falhar, as páginas consultam a API a cada 5 segundos (30 no Dashboard) e voltam a ele sozinhas (`src/lib/follow.ts`).
- Local: `npm run local:demo` em `serverless-live-execution-api` e `npm start` aqui (`src/setupProxy.js` liga os dois).

## Bots

A página **Bots** cria, lista, para e exclui os robôs que rodam na AWS, para membros e admins. Ela é outro projeto, o `tbot-management-ui`, com site e deploys próprios no Netlify, e abre dentro do dashboard (`src/components/bots/BotsView.tsx`) com o mesmo menu e o mesmo login.

- O arquivo da página vem de `/bots-app/app.js`, que o Netlify busca no site do `tbot-management-ui` (`netlify.toml`) depois que `gate.js` confere a sessão.
- As chamadas passam por `/api/bots` (`netlify/functions/bots.mjs`), que repassa para `serverless-tbot-management-api`, no repositório `tbot-lambda-collection`. Essa API só aceita tokens do próprio grupo de usuários do Cognito, e o dashboard entra nele com uma conta de serviço.
- Variáveis no Netlify, escopo Functions: `BOTS_API_URL`, `BOTS_COGNITO_POOL`, `BOTS_COGNITO_CLIENT`, `BOTS_API_USER` e `BOTS_API_PASSWORD`. Sem elas, a página avisa que a gestão de bots não está conectada. Se o Cognito for recriado, elas mudam.
- As chaves de corretora e de banco de cada bot não voltam para o navegador. Quem criou, parou ou excluiu um bot fica no log da função.
