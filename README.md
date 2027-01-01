# Invite Site

Plataforma de convites digitais, nome provisório. Aplicação React/TypeScript e Supabase para criar eventos, emitir convites individuais sem login, gerenciar RSVP e acompanhantes, sugestões/reservas de presentes e mensagens privadas.

## Desenvolvimento

Node.js 22+ e npm.

```bash
npm ci
npm run dev
npm test
npm run build
```

Sem variáveis configuradas, a aplicação oferece uma demonstração interativa **em memória** (#demo). Nenhuma confirmação de demonstração é enviada ao banco. O painel real (#admin) exige Supabase.

## Conectar o modo real (ambiente de teste primeiro)

O projeto Invite Site já recebeu a migration inicial e a Edge Function pela integração Supabase. Se estiver usando esse mesmo projeto, **não reaplique a migration**; o arquivo foi alinhado com a versão registrada no Supabase. Para outro projeto de teste, siga os passos abaixo. Por padrão, a função permite somente as origens locais `http://localhost:5173` e `http://127.0.0.1:5173`; configure `ALLOWED_ORIGINS` explicitamente antes de disponibilizar um domínio de produção.

1. Crie um projeto Supabase separado para testes. Em Auth, desative cadastro público; crie o organizador manualmente em Authentication / Users. Não coloque senhas no repositório.
2. Copie `.env.example` para `.env.local` e preencha URL do projeto e chave publicável, nunca a chave service_role ou secret key. 
3. Instale e autentique a CLI Supabase, vincule ao projeto de **teste**, revise a migration e execute:

```bash
supabase link --project-ref <REF_DE_TESTE>
supabase db push
supabase secrets set ALLOWED_ORIGINS=http://localhost:5173
supabase functions deploy invitation --no-verify-jwt
```

A Edge verifica JWT nas emissões administrativas e token nas operações públicas. No dashboard, confira a configuração da função e os segredos automáticos SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY. ALLOWED_ORIGINS deve listar explicitamente as origens autorizadas, separadas por vírgula e sem barra final. Defina a origem exata de produção antes do deploy. Nunca exibir segredos server-side.

4. Execute npm run dev, entre em #admin, crie um rascunho, preencha data/local/prazo, salve e publique. Cadastre convidados e gere links individuais em #t=TOKEN. Copie o link ao emitir; emitir outro invalida o anterior.
5. Teste o link em navegador anônimo, RSVP e atualização em outro navegador. Faça teste cruzado com dois administradores, inclusive chamada direta à API. Revise logs/headers e backups antes de publicar dados reais.
6. Configure recuperação administrativa no Supabase; teste reset no ambiente de teste ou use procedimento manual autenticado no painel Supabase. Não há recuperação por e-mail na UI atualmente.

## Hospedagem

Build estático Vite: npm run build, pasta dist. Defina URL e chave publicável nas variáveis de build. O roteamento usa fragmentos e funciona em subdiretório sem fallback SPA. O link individual não inclui token no caminho de rede; ainda é uma credencial de posse, que pode ser encaminhada. Não incluir em logs, analytics ou URLs de terceiros. Configurar HTTPS, Cache-Control no-store para respostas Edge, headers de segurança/CSP adequados ao domínio, limites de tráfego do provedor e backup/restore. Não publicar dados reais em GitHub.

## Estado

- Implementado: login, eventos, tema, preview, dashboard, convidados, links rotacionáveis, RSVP, acompanhantes, sugestões/reservas, calendário, mapa, mensagens privadas, CSV.
- Validado localmente: TypeScript, build, testes unitários e SQL em PostgreSQL WASM (PGlite com papéis Auth simulados). Isso **não substitui** teste em Supabase real, Edge/Deno, autenticação, concorrência de múltiplas conexões ou produção.
- Ainda pendente: criação/vinculação do projeto Supabase real, teste de ponta a ponta com as funções implantadas, revisão de headers e abuso distribuído, recuperação, backups, deployment e dados definitivos do evento.
- Limites: cadastro fechado deve ser configurado no Auth; rate limit durável por hash de convite/compartilhado para desconhecidos, não por IP; em escala maior adicionar proteção de gateway e limpeza de buckets antigos. Horário de edição fixado em Brasília para primeiro caso de uso; datas atuais UTC persistidas. Se alterar data, revisar expiração dos links e reemitir se necessário. Reserva opcional por flag (desativada por padrão). A lista é uma sugestão, não confirmação de compra.
- Ciclos futuros: galeria/cápsula de memórias, editor de temas avançado, QR, Storage e onboarding multiusuário.

## Estrutura

- src/: interface, client API, helpers
- supabase/migrations/: schema, RLS, funções SQL e constraints
- supabase/functions/invitation/: Edge Function
- tests/: testes locais
- docs/: decisões e roteiro

## Fase 2 — Capítulo

O convite público e a prévia do organizador agora compartilham o mesmo visual editorial: envelope personalizado, lacre interativo, abertura animada com opção de pular, capa com numeral romano calculado a partir da idade, carta, detalhes, confirmação, presentes e recados. Os três temas continuam disponíveis; o tema noturno recebeu a paleta azul e creme. A abertura não modifica o token nem realiza escritas no banco. O modo demonstrativo permanece em memória.

Para visualizar, acesse `/#demo`. A demonstração apresenta o conceito Capítulo XIX, sem inventar data ou endereço; o convite real usa os campos cadastrados no evento. Nenhuma migration ou nova variável de ambiente é necessária. Fotos, editor visual avançado, trilha sonora e álbum continuam em etapas futuras.

Verificação local: `npm run build` e `npm test`. Checklist manual: abrir/pular/rever o envelope, confirmar com acompanhante, reservar e cancelar presente, recusar (libera as reservas), enviar e editar recado; conferir em mobile e desktop, com movimento reduzido, prévia privada e um convite real de teste.

## Preparação do convite real

No painel, crie o evento, preencha data, local e prazo de confirmação, e informe em **Orientações para convidados** o valor e a forma de pagamento confirmados. Há uma sugestão de texto editável para um rodízio; ela nunca é aplicada automaticamente. As orientações também aparecem antes do botão de confirmação, mesmo se o convidado usar o atalho da capa.

Personalize cores, fonte e fotos, salve, revise e publique. Em Convidados, gere um link por pessoa; copie ou abra a opção de compartilhamento do dispositivo. Se ela não estiver disponível, copie a mensagem pronta. Escolha manualmente o destinatário e mantenha os links individuais privados. Nenhuma mensagem é enviada automaticamente.

### Agenda, sugestões de presentes e recados
- O botão **Adicionar ao Google Agenda** abre o editor de evento preenchido; o convidado confirma em Salvar. O botão separado de arquivo .ics é uma alternativa para outras agendas. Sem término informado, os dois sugerem duas horas, editáveis no calendário. Não enviamos o link individual do convite em parâmetros do calendário.
- Em **Sugestões de presentes**, cadastre opcionalmente nome, descrição, valor aproximado e link do produto. A seção do convidado aparece apenas quando ativada e existe pelo menos um item visível; a prévia da lista usa os itens salvos. Consulte ou reserve conforme a configuração; não há integração de pagamento.
- O convidado deixa e atualiza seu recado privado até o prazo de confirmação. Em **Recados privados**, o anfitrião pode ler, identificar o remetente e atualizar a lista. Não há envio automático de WhatsApp, e-mail ou publicação em mural.

### Revisão final
- Links de convidados são isolados por token; trocar para um link inválido ou perder a autorização durante uma ação retira imediatamente os dados anteriores da tela.
- Os formulários do organizador protegem rascunhos não salvos ao navegar ou recarregar. Se a gravação for confirmada mas a atualização da lista falhar, o painel informa a diferença, sem incentivar repetir a operação.
- Correções de RSVP permitem escolher a resposta, acompanhantes dentro do limite e registrar o motivo. Limites não podem ficar abaixo de acompanhantes já confirmados.
- Ao reagendar um evento, links não revogados e ainda válidos acompanham o novo término (ou início, se não houver término), mais 24 horas. Links revogados, inativos ou já expirados não são reativados; emita novos quando necessário. Informe os convidados sobre alterações.

- Em **Visão geral → Detalhes do evento → Excluir evento**, o organizador pode apagar um rascunho, evento publicado ou arquivado. A confirmação exige o nome exato do evento selecionado. O servidor verifica a propriedade, exclui os dados relacionados em uma transação e invalida os links desse evento. A operação não é reversível pelo painel; arquivar continua disponível para preservar um evento publicado.
