# Meus gastos: como instalar no iPhone

## Por que é seguro

- **Os dados ficam só no iPhone**, no armazenamento do próprio app. Não existe servidor, conta nem login, e nada é ligado ao Claude.
- O app **não consegue enviar dados para nenhum lugar**: uma regra de segurança (Content-Security-Policy) bloqueia qualquer conexão com outros sites. Ele também não usa fontes, anúncios nem estatísticas de fora.
- O que fica hospedado na internet são **só os arquivos do app** (o "programa"), iguais para qualquer pessoa. Seus gastos nunca saem do celular.
- O app funciona **sem internet** depois da primeira abertura.

## 1. Colocar os arquivos num endereço https (grátis, uma vez só)

O iPhone só instala um app web que esteja num endereço `https://`. O jeito mais simples é o **GitHub Pages**:

1. Crie uma conta grátis em github.com, se ainda não tiver.
2. Clique em **New repository**, dê um nome (ex.: `gastos`) e crie o repositório.
3. Clique em **uploading an existing file** e arraste **todos os arquivos desta pasta**: `index.html`, `app.js`, `style.css`, `sw.js`, `manifest.webmanifest`, `icon-180.png` e `icon-512.png`. Depois clique em **Commit changes**.
4. Vá em **Settings › Pages**. Em "Branch", escolha **main** e clique em **Save**.
5. Depois de 1 a 2 minutos, o endereço aparece no topo dessa página, algo como `https://seu-usuario.github.io/gastos/`.

> Num repositório público, qualquer pessoa pode ver o **código** do app, mas não os seus dados, que ficam só no iPhone. Se preferir esconder até o endereço, dê ao repositório um nome difícil de adivinhar.

## 2. Instalar no iPhone

1. Abra o endereço no **Safari**. Precisa ser o Safari.
2. Toque em **Compartilhar** (o quadrado com a seta) › **Adicionar à Tela de Início** › **Adicionar**.
3. Abra sempre pelo **ícone amarelo "Gastos"**. Os dados do ícone ficam separados dos dados do Safari.

## 3. Primeiros passos no app

1. **Menu › Adicionar cartão**: informe nome, limite, dia do fechamento e dia do vencimento.
2. **Orçamento**: quanto você quer gastar por mês, somando tudo.
3. **+ Novo gasto**: escolha o cartão e as parcelas. O app mostra em qual fatura cada compra cai.

O que o app mostra:
- **Ainda pode gastar este mês**: orçamento menos o que vence no mês, com uma sugestão de valor por dia.
- **Fatura fechada**: valor, data de vencimento e quantos dias faltam. Toque em "Marcar como paga" depois de pagar.
- **Fatura aberta**: quanto já acumulou, quando fecha e quando vence.
- **Limite disponível** de cada cartão, já descontando as parcelas futuras.

## 4. Importar a fatura do banco

1. No app do banco, exporte a fatura em **CSV ou OFX**. No Nubank, por exemplo: Fatura › Exportar fatura.
2. No Gastos: **Menu › Importar**, escolha o arquivo, o cartão e **em qual fatura** os lançamentos devem entrar.
3. Pagamentos e estornos são ignorados. Lançamentos que já existem não são duplicados.

## 5. Registrar compras do Apple Pay automaticamente

No app, em **Menu › Como registrar compras do Apple Pay**, tem o passo a passo da automação do app Atalhos. Cada compra fica salva num arquivo `gastos-applepay.txt`, que você importa no app de vez em quando.

## Cartão alimentação/refeição (VA/VR)

Em **Menu › Adicionar cartão**, marque **"Cartão benefício (VA/VR)"**. As compras feitas com ele aparecem só como informação ("Usado em dezembro") e **não entram** no total do mês, no orçamento nem nas categorias.

Se não quiser nem registrar essas compras, é só não marcar o cartão VA/VR na automação do Atalhos.

## 6. Backup (importante)

Como os dados ficam só no iPhone, **apagar o ícone da tela de início apaga os dados**. Faça backup de vez em quando em **Menu › Fazer backup** e salve o arquivo no app Arquivos ou no iCloud Drive. Para recuperar, use **Menu › Restaurar backup**.

## Atualizar o app no futuro

Basta enviar os arquivos novos para o mesmo repositório do GitHub. Seus dados no iPhone continuam lá.
