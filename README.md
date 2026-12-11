# Tex Manager

**Sistema de gestão gratuito e de código aberto para pequenos negócios.** Controle custos, monte a ficha técnica dos produtos, defina preços com margem real, registre vendas e encomendas, acompanhe estoque, impostos (MEI / Simples Nacional) e lucro, tudo num app de computador que funciona **sem internet** e guarda os dados **só na sua máquina**.

Tudo é editável: nome do negócio, **sua própria logo**, categorias, canais de venda, formas de pagamento e taxas, etapas do processo de produção, checklist, metas e programa de fidelidade.

![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-green) ![Windows](https://img.shields.io/badge/Windows-x64-blue)

## Para quem serve

Para quem compra insumos, produz ou monta algo e vende: pequenas fábricas e oficinas, artesanato, confecção, cosméticos e saboaria, gráficas e personalizados, marcenaria, revenda com montagem de kits, prestadores de serviço que usam material, e qualquer MEI que precisa saber **quanto custa, por quanto vender e quanto sobra no fim do mês**.

## Funcionalidades

| Área | O que faz |
|---|---|
| **Painel** | Resultado do mês: faturamento, custo da mercadoria vendida, taxas, impostos, despesas e lucro líquido. Ponto de equilíbrio, uso do limite do MEI e metas semanais. |
| **Caixa rápido** | Lançamento de venda em poucos toques: produto, quantidade e forma de pagamento. |
| **Encomendas** | Pedidos por data com sinal, saldo a receber, status e mensagem pronta para WhatsApp. As reservas entram no planejamento da produção. |
| **Vendas e clientes** | Histórico com exportação CSV, ficha de cada cliente e programa de fidelidade configurável. |
| **Produção** | Registro de lotes com pesagem em cada etapa, rendimento real x ficha técnica, planejador de compra (quanto comprar e a que horas começar) e padrões de produção. |
| **Precificação** | Ficha técnica com insumos, mão de obra, kits/combos e **perda por etapa**. Mostra o custo real por unidade ou por kg pronto e sugere o preço pela margem desejada. |
| **Insumos e estoque** | Preço atual de cada insumo, controle de estoque com alerta de mínimo. |
| **Cotações** | Cotações por fornecedor e comparação com o preço que você paga. |
| **Compras e despesas** | Compras atualizam preço e estoque. Despesas fixas e avulsas entram no resultado. |
| **Relatórios em PDF** | Resultado do mês, fichas técnicas, lista de compras, caixa do dia, encomendas e padrões. |
| **Celular** | Lança vendas e lotes pelo celular na mesma rede Wi-Fi, com QR code e chave de acesso. |
| **Backup** | Exportar e importar, backup automático semanal em qualquer pasta (ex.: Google Drive). |

### Como o custo é calculado

Para produtos vendidos por **unidade**:

```
custo por unidade = (insumos + mão de obra + itens de kit) ÷ unidades que o lote rende
```

Para produtos vendidos por **peso, com perda no processo** (cada etapa tem seu % de perda):

```
kg pronto           = kg de entrada × (1 − perda etapa 1) × (1 − perda etapa 2) × (1 − perda etapa 3)
custo real do kg    = valor pago pela matéria-prima ÷ kg pronto
                    + (demais insumos + mão de obra − sobras reaproveitadas) ÷ kg pronto
```

Preço sugerido:

```
preço = custo ÷ (1 − margem desejada − taxa da forma de pagamento − imposto %)
```

Os nomes das três etapas (por padrão Preparação, Processo e Acabamento) e a categoria da matéria-prima principal são definidos em **Configurações**. Ao registrar lotes reais, o app calcula a sua perda média e você aplica na ficha com um clique.

## Sua marca

Em **Configurações > Sua logo**, escolha uma imagem PNG ou JPG. Ela aparece no menu lateral, no cabeçalho dos relatórios em PDF e na tela do celular. O nome do app continua Tex Manager; o nome do seu negócio, a cidade e a frase do rodapé também são editáveis.

## Instalar (Windows)

1. Baixe `TexManager-Instalador-x.y.z.exe` em **[Releases](../../releases)**.
2. Execute. Como o instalador não é assinado digitalmente, o Windows SmartScreen pode avisar: clique em **Mais informações > Executar assim mesmo**.
3. Instala só para o seu usuário, sem pedir administrador.

O app começa vazio. Sugestão de ordem: **Configurações** (negócio, logo, impostos, taxas) → **Insumos** → **Precificação** (produtos) → **Vendas**.

Os dados ficam em `%APPDATA%\TexManager\tex-manager-dados.json`. Faça backups em **Backup**.

## Rodar a partir do código

Requer [Node.js](https://nodejs.org) 20 ou mais novo.

```bash
npm install
npm start            # abre o app
npm run dist:win     # gera o instalador do Windows em dist/
```

Também abre em macOS e Linux com `npm start` (o empacotamento para esses sistemas não está configurado).

## Estrutura

```
src/main.js       processo principal (arquivos, PDF, backup, servidor do celular)
src/preload.js    ponte segura entre a interface e o sistema
src/app.js        interface e regras de negócio (HTML/CSS/JS puro, sem framework)
src/edicao.js     nome, cidade, frase e logo padrão de uma instalação nova
src/mobile.html   página usada no celular
src/vendor/       qrcode-generator (MIT, Kazuhiko Arase)
installer/        script NSIS alternativo para gerar o instalador
```

## Avisos

- Valores de impostos (DAS do MEI, limite anual, alíquotas) mudam com o tempo. Confira e ajuste em Configurações.
- O app ajuda na gestão, mas não substitui um contador.

## Contribuir

Sugestões e correções são bem-vindas: abra uma *issue* ou um *pull request*.

## Licença

[MIT](LICENSE): use, modifique e distribua à vontade, inclusive comercialmente.
