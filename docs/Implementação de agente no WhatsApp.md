# Implementação de agente no WhatsApp

Estudo de viabilidade e desenho de implementação. Documento portátil, para acompanhar mais de um projeto. O caso trabalhado é o Louzada Entregas. Nenhuma linha de aplicativo foi alterada para ligar o WhatsApp: isto é o plano, não o canal em produção.

Data das fontes: 24 a 25 de outubro de 2026. Documento reunido em 29 de outubro de 2026.

## Veredito

É viável. Um número próprio do software recebe texto, áudio, foto e arquivo de quem está autorizado. Cada comando cai nos serviços que o aplicativo já usa. A resposta volta na mesma conversa do WhatsApp.

O caminho vigente é a WhatsApp Cloud API, com webhook assinado. O cérebro continua sendo o interpretador do próprio software. No Louzada, isso é `src/lib/logistics`.

O número só responde a quem escreveu. Ele não manda mensagem para dentista, motoboy ou cliente.

## O que a pessoa vê

No WhatsApp de quem opera aparece uma conversa, igual à de qualquer contato. Por baixo, essa conversa é o número do software. A pessoa adiciona o número e passa a mandar áudio e texto ali. As confirmações voltam nessa mesma conversa.

Quando a Meta aprovar o nome de exibição, o topo pode mostrar o nome do negócio. No Louzada, “Louzada Entregas”. Se a pessoa salvar o contato no celular com esse nome, a lista de conversas mostra o nome que ela escolheu.

## Quem pode mandar comando

Adicionar o número não basta. O celular precisa estar na lista de autorizados e ligado a quem já entra no software. No Louzada, cada celular aponta para uma `IntraUser`, e `createdById` continua sendo quem gravou.

Número desconhecido recebe uma recusa curta, sem lista de clientes e sem criar tarefa. Mensagem de grupo é ignorada. A Meta pode entregar a mesma mensagem duas vezes; a gravação usa o identificador da mensagem para acontecer uma vez só.

## O que conta como custo

Conta a resposta que o número entrega no WhatsApp da pessoa. É essa resposta que entra nas 1.000 do mês e, da 1.001ª em diante, custa R$ 0,035 no Brasil.

A mensagem que a pessoa manda, áudio ou texto, entra de graça e fica fora dessa conta. Criar a tarefa dentro do aplicativo também fica fora. Esse trabalho é da inteligência que já transcreve o áudio, numa conta separada da Meta.

Exemplo. A operadora manda: “coleta no Marcelo amanhã às cinco”. Esse áudio custa zero na franquia. O software entende e grava o rascunho. O número responde: “Coleta no Marcelo, amanhã até 17h. Confirmar?”. Essa resposta é 1 das 1.000. Ela toca em Confirmar. O toque custa zero. O número responde “Gravado.”. Essa segunda resposta é mais 1. Um comando desse tipo consome duas vagas da franquia.

“Mensagem ativa”, no vocabulário do WhatsApp, é o número escrevendo primeiro, sem ninguém ter falado nas últimas 24 horas. Neste desenho a operadora começa a conversa. O que entra nas 1.000 são as respostas do número depois que ela já escreveu. Fora da janela de 24 horas, um aviso espontâneo exige um modelo aprovado pela Meta.

A franquia é de 1.000 respostas de serviço por número, zera no dia 1 e não acumula. Mensagem de serviço não tem desconto por volume. Sem cartão na conta de mensagens, a Meta entrega as 1.000 grátis e corta as seguintes. Vigência da tarifa: rate card Brazil em reais, 1º de outubro de 2026.

Premissa de uso, 22 dias úteis, duas respostas por comando:

| Ritmo | Respostas no mês | Custo Meta depois da franquia |
| --- | ---: | ---: |
| Enxuto, 20 comandos por dia | 880 | R$ 0 |
| Rotina, 40 comandos por dia | 1.760 | cerca de R$ 27 |
| Dia cheio, 80 comandos por dia | 3.520 | cerca de R$ 88 |

A transcrição continua na chave de inteligência que o aplicativo já usa. Um provedor no meio do caminho, como Twilio ou 360dialog, soma a taxa dele. O aluguel do número virtual é outra conta, separada dos R$ 0,035.

## Aviso aos 80% da franquia

O aplicativo conta cada resposta que a Meta confirma como entregue, no fuso da conta de mensagens, e zera no dia 1.

| Marco no mês | Respostas entregues | O que a operação vê |
| --- | ---: | --- |
| 80% da franquia | 800 | Aviso único no painel e no WhatsApp |
| Fim da franquia | 1.000 | Segundo aviso: a próxima resposta passa a R$ 0,035 |
| Depois da franquia | 1.001 em diante | Cada resposta entregue custa R$ 0,035 |

O aviso sai uma vez por marco, por mês. A faixa no painel não gasta franquia. A mensagem no WhatsApp gasta uma resposta. Oitocentas respostas podem ser cerca de 400 comandos. O contador olha a resposta entregue, que é a unidade da cobrança.

Este contador ainda não foi construído. Ele passa a fazer sentido quando o número existir.

## Número sem chip

Dá para ter o WhatsApp do software sem chip e sem aparelho. O que se contrata é um número virtual brasileiro, que recebe o código de verificação da Meta. Depois disso, o número existe só dentro do software e deixa de abrir no aplicativo verde do celular.

A Meta aceita número móvel, fixo e VoIP, desde que seja do negócio, tenha DDD e receba ligação internacional ou SMS com um código de seis dígitos. O tipo que ela trata como recomendado é o móvel. No fixo e no VoIP, o caminho que ela indica é a ligação de voz. Número de site que recebe SMS por alguns minutos falha nessa etapa.

Para o modelo deste estudo, a opção escolhida é o número virtual móvel da Salvy, publicado a R$ 29,90 por mês. O produto é descrito como um número apenas para WhatsApp Business, sem chip, sem plano de dados e sem ligação. O SMS de verificação aparece no painel, ou chega por aviso automático.

O fixo virtual da Numio permanece como reserva se o SMS da Meta não aparecer. A verificação dele é por ligação. Preço publicado em 13 de outubro de 2026: R$ 25,90 por mês, ou R$ 16,90 no plano anual. A diferença de aluguel é de cerca de R$ 4 por mês. O preço de cada resposta da Meta é o mesmo nos dois.

Passos para criar o número exclusivo:

1. Criar o portfólio da empresa no Meta Business Suite, com o CNPJ. O nome de exibição passa por revisão da Meta.
2. No WhatsApp Manager, adicionar o número virtual e pedir o código por SMS, no móvel, ou por ligação, no fixo.
3. Digitar o código que aparecer no painel do fornecedor. Guardar o PIN de seis dígitos que a Meta pede nessa hora.
4. Ligar o número à Cloud API. As pessoas autorizadas adicionam o contato no WhatsApp delas e conversam com ele. O software é quem responde.

A própria Meta gera um número de teste no painel do aplicativo. Ele serve para ensaio. O número que a operação salva é o virtual, no nome do negócio.

Um chip novo, que nunca entrou no WhatsApp comum, entra direto na Cloud API. Levar um número pessoal exige apagar a conta do aplicativo comum. Coexistência com o aplicativo WhatsApp Business existe na documentação de junho de 2026 e pede cadastro por um provedor parceiro da Meta. Para um número exclusivo do software, o número virtual novo é o caminho curto.

## Como a mensagem vira ação

1. A pessoa autorizada manda texto, áudio, foto ou arquivo para o número.
2. A Meta chama um endereço HTTPS do aplicativo.
3. O aplicativo confere a assinatura, recusa número fora da lista e ignora repetição da mesma mensagem.
4. Áudio baixa na hora e passa pelo transcritor. Texto entra direto.
5. Os interpretadores do software montam o rascunho.
6. O número responde com o resumo e até três botões: Confirmar, Ajustar, Descartar. A escolha entre várias pessoas cabe numa lista de até dez itens.
7. Confirmar chama o mesmo serviço que o painel já usa.
8. Painel e demais telas leem o mesmo registro.

A nota de voz chega como áudio OGG/Opus. Imagem JPEG ou PNG até 5 MB. Documento, inclusive PDF, até 100 MB. A Meta guarda o arquivo do webhook por 7 dias. O aplicativo baixa na hora.

No Louzada, o áudio passa por `transcribeLogisticsMedia`. Em seguida valem `interpretLogisticsTranscript`, `interpretLogisticsEdits` e `interpretContactUpdates`. Confirmar chama `confirmLogisticsIntake`, `applyLogisticsEdit` ou `registerSpokenClient`.

`src/lib/crm/whatsapp-outreach.ts` só monta um link `wa.me` para uma pessoa abrir no próprio celular. Esse arquivo não é um robô e não entra neste desenho.

## Funções do Louzada e o que falta na frase

Fonte: `src/server/services/logistics.ts` e `src/lib/logistics`, lidos em 24 de outubro de 2026. Oito de quatorze funções já nascem de uma frase.

| Função no app | O que já existe | No WhatsApp |
| --- | --- | --- |
| Coleta ou entrega em lote | Áudio e texto já viram rascunho | Entra igual, com a mesma revisão |
| Confirmar o lote | Botão do painel grava a tarefa | Botão Confirmar na conversa |
| Cliente novo | Pergunta antes de cadastrar | A mesma pergunta, por botão |
| Entregador novo | Pergunta antes de cadastrar | A mesma pergunta, por botão |
| Endereço e telefone | Frase já atualiza o cadastro | Entra como texto |
| Editar data, hora, tipo, cliente ou entregador | Frase já altera a tarefa | Entra como texto ou áudio |
| Alocar motoboy | Clique no card; a escrita existe | Falta a frase “coloca o João” |
| Concluir | Clique no card; a escrita existe | Falta a frase “conclui a coleta” |
| Cancelar | Ação pronta no serviço | Falta a frase “cancela a entrega” |
| Reabrir | Ação pronta no serviço | Falta a frase correspondente |
| O que tem hoje | A listagem do dia existe | Falta entender a pergunta |
| Mover na grade da agenda | Arrastar já grava data e hora | A frase de edição cobre a mudança; o gesto fica no painel |
| Foto e arquivo como ordem | O transporte da Meta entrega o arquivo | A logística ainda não lê imagem nem PDF como comando |
| Avisar dentista ou motoboy | Fora do fluxo atual | Fora deste desenho: o número só conversa com quem opera |

As duas colunas do dia, o arrastar da agenda e o diretório visual continuam na tela. Foto de comprovante do financeiro é outro fluxo: o WhatsApp transporta o arquivo, e o interpretador de logística não lê imagem.

Em outro projeto, a tabela troca de conteúdo. O canal, a franquia, o número virtual e o aviso dos 80% permanecem.

## Referências

Contagens de estrelas são as públicas em 24 de outubro de 2026.

| Referência | O que mostra | Uso neste estudo |
| --- | --- | --- |
| Meta Cloud API, webhooks e mídia | Texto, áudio, imagem, documento e botões oficiais | Base do canal |
| fbsamples/whatsapp-api-examples | Webhook, mídia e validação de assinatura. 294 estrelas | Molde do recebimento |
| fbsamples/whatsapp-business-jaspers-market | Botão de resposta e webhook. 714 estrelas, Apache-2.0 | Molde da confirmação |
| evolution-foundation/evolution-api | Cerca de 9,9 mil estrelas. Tem Cloud API e também Baileys | Consultar eventos. O modo QR fica de fora |
| chatwoot/chatwoot | Caixa de entrada na API oficial. Recusou integração Baileys | Confirma o risco do acesso não oficial |
| WhiskeySockets/Baileys e whatsapp-web.js | Falam com o WhatsApp Web por conta ligada em QR | Fora da produção: a Meta trata como uso não autorizado |
| Stint (stint.co) | App de turnos no Reino Unido. Nasceu em grupo de WhatsApp e virou app | Sem repositório de agente de comando |
| Ma | Interface por WhatsApp, repositório fechado | Exemplo de produto, sem código para ler |
| MAI, repositório XiRoSe | Agente aberto no nome parecido. Gateway não oficial e pode escrever em outros chats | Desenho oposto: aqui o número não escreve para terceiros |

Vim, Trinks IA, Ergo, Qenda e RobotiZap conversam com o cliente para marcar horário. No Louzada o papel é o inverso: o número é o console de quem opera, e o dentista não entra nessa conversa.

## Fontes

Documentação Pricing, Media, Business phone numbers e Interactive reply buttons da Meta. Repositórios fbsamples e evolution-foundation/evolution-api. Página de onboarding do WhatsApp Business app, atualizada em 26 de junho de 2026. CSV de tarifas BRL citado a partir do rate card de 1º de outubro de 2026. Páginas públicas da Salvy e da Numio, consultadas em 25 de outubro de 2026.
