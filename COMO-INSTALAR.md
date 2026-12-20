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

Na primeira vez, a tela Início mostra **"Vamos configurar"** com 3 passos: quanto você recebe, seus cartões e o primeiro gasto.

- **Botão + (no meio da barra de baixo)**: lança um gasto ou uma receita. Digite só os números do valor (6 5 0 0 0 0 vira R$ 6.500,00), toque na categoria, escolha como pagou e pronto. No cartão de crédito, escolha as parcelas e o app mostra em qual fatura entra.
- **Conta fixa / Recebo todo mês**: ligue para aluguel, internet, assinaturas e salário. O app repete todo mês.
- Para parar uma receita ou conta fixa, abra-a no mês em que ela deve acabar e toque em **Excluir**. Os meses anteriores continuam no histórico.
- **Ajustes (ícone no canto superior direito)**: cartões, receitas e contas fixas, importar fatura, Apple Pay e backup.
- **Olho no topo**: esconde os valores quando alguém está olhando a tela.

**Início**
- **Livre para gastar**: o que você recebe menos o que já gastou ou comprometeu no mês, e quanto dá para gastar por dia até o fim do mês.
- Entrou × saiu, contas fixas, parcelas e gastos do dia a dia.
- **Cartões**: toque num cartão para ver as faturas, o limite e marcar a fatura como paga. Quando uma fatura está para vencer, aparece um aviso no topo.
- Para onde foi o dinheiro e os últimos lançamentos.

**Lançamentos**
- Tudo do mês, agrupado por dia, com busca e filtros (gastos, receitas, contas fixas, parcelas, cada cartão). Toque num lançamento para editar.

**Planejar**
- **Previsão do que vai guardar no ano**: meses já fechados mais a previsão dos próximos, usando as receitas fixas, as contas fixas, as parcelas e a sua média de gastos.
- Gráfico mês a mês (toque num mês para ver os valores), para onde vai o dinheiro, sugestões de onde economizar, onde você mais gasta e o que já está comprometido nos próximos meses.

**Aba Investir**
- Cadastre cada investimento com o tipo (% do CDI, prefixado, IPCA+, poupança ou renda variável), o saldo atual e o aporte mensal.
- O app mostra quanto o seu patrimônio rende hoje por mês, o rendimento previsto em 12 meses (bruto e com o IR estimado) e a evolução mês a mês.
- Em "E se você investir o que sobra?", a sobra prevista do mês é simulada a 100% do CDI em 12 meses e em 5 anos.
- Atualize o **CDI** e o **IPCA** em "Taxas de referência" quando o Copom mudar a Selic, e o saldo dos investimentos de vez em quando.
- As projeções usam as taxas que você informou e **não são recomendação de investimento**.

**Outras facilidades**
- **Ocultar valores**: esconde todos os valores, útil para usar o app em público.
- Ao digitar uma descrição que você já usou, o app sugere o nome e repete a categoria e a forma de pagamento da última vez.
- Se você ficar 30 dias sem fazer backup, o app avisa.

Compras no cartão de crédito contam no mês em que a fatura vence, que é quando o dinheiro sai da conta.

## 4. Importar fatura do cartão ou extrato da conta

Em **Ajustes › Importar fatura ou extrato**, escolha o arquivo em **PDF, CSV ou OFX**. O app reconhece sozinho se é fatura ou extrato, e você pode trocar no topo da tela. O arquivo é lido dentro do iPhone e nada é enviado para fora.

**Fatura do cartão**
- Escolha o cartão e **em qual fatura** os lançamentos entram.
- Compras parceladas ("Parcela 3/10") viram uma compra de 10 parcelas: as próximas já aparecem nas faturas seguintes e no limite. Se você já tinha importado parcelas soltas, reimportar a fatura corrige.
- Pagamentos e estornos são ignorados.

**Extrato da conta**
- Entradas viram **receitas**; saídas (Pix, débito, boletos, saques) viram **gastos**.
- Ficam de fora, para nada contar duas vezes: o **pagamento da fatura do cartão** (as compras do cartão já contam) e as **aplicações e resgates** de investimentos.
- Entradas e saídas com o mesmo valor de uma **receita fixa ou conta fixa** já cadastrada no mês (salário, aluguel) não são lançadas de novo.
- Transferências entre suas próprias contas podem aparecer como receita ou gasto: apague as que não forem.

Lançamentos que já existem não são duplicados, e o botão **Desfazer** logo após importar volta tudo como estava. PDF protegido por senha ou escaneado (imagem) não pode ser lido: nesse caso, exporte em CSV ou OFX no app do banco.

## 5. Registrar compras do Apple Pay automaticamente

No app, em **Ajustes › Registrar compras do Apple Pay**, tem o passo a passo da automação do app Atalhos. Cada compra fica salva num arquivo `gastos-applepay.txt`, que você importa no app de vez em quando.

## Cartão alimentação/refeição (VA/VR)

Em **Ajustes › Adicionar cartão**, ligue **"Vale alimentação/refeição"**. As compras feitas com ele aparecem só como informação ("Usado em dezembro") e **não entram** no total do mês, no orçamento nem nas categorias.

Se não quiser nem registrar essas compras, é só não marcar o cartão VA/VR na automação do Atalhos.

## 6. Backup (importante)

Como os dados ficam só no iPhone, **apagar o ícone da tela de início apaga os dados**. Faça backup de vez em quando em **Ajustes › Fazer backup** e salve o arquivo no app Arquivos ou no iCloud Drive. Para recuperar, use **Ajustes › Restaurar backup**.

## Atualizar o app no futuro

Basta enviar os arquivos novos para o mesmo repositório do GitHub. Seus dados no iPhone continuam lá.
