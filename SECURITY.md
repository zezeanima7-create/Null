# Segurança do Meme Ocean

## Não publique segredos
Nunca coloque senhas, tokens, chaves privadas, credenciais de banco ou tokens de serviços em `index.html`, JavaScript executado no navegador ou commits do Git. Tudo que chega ao navegador pode ser inspecionado.

Guarde credenciais somente em variáveis de ambiente no serviço que hospeda o servidor. Se uma credencial real já foi publicada, revogue-a/rotacione-a no serviço correspondente; apagar o texto em um commit novo não apaga cópias do histórico.

## Arquivos protegidos
O servidor `null.js` não deve ser entregue como arquivo estático. O servidor agora responde 404 para arquivos internos e ocultos, incluindo `.env`, `.git`, `null.js` e `meme-ocean-data.json`.

O arquivo `.gitignore` evita que arquivos locais de ambiente, dados de jogadores, logs e dependências sejam adicionados por engano. Ele não remove arquivos que já estejam rastreados pelo Git.

## Limitação atual da API
A API atual é um protótipo. O ID do jogador é enviado pelo navegador e não é autenticação. Não use este modelo para guardar dados pessoais ou proteger moedas/itens competitivos em produção. Antes de abrir o jogo ao público, implemente autenticação, validação de progresso no servidor e armazenamento apropriado.

## Repositório público
O código de `index.html` e os commits de um repositório público podem ser vistos por qualquer pessoa. Não existe uma forma confiável de esconder segredos dentro do código público do navegador. Para manter o código-fonte privado, altere a visibilidade do repositório nas configurações do GitHub.
