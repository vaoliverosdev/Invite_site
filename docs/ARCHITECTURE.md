# Arquitetura e decisões — v0.1.0

Fluxo de desenvolvimento integralmente no Codex, sem Lovable. PRD original permanece como referência de produto; dados reais não são commitados no repositório público.

- React + TypeScript + Vite; CSS próprio e ícones Lucide, sem dependência de um kit de componentes. Navegação hash (#admin, #demo, #t=TOKEN) para manter compatibilidade com hospedagem estática.
- Supabase Auth apenas para organizadores. SELECTs administrativos com JWT e políticas de propriedade. Nenhuma escrita direta client-side: organizer_action é SECURITY DEFINER com auth.uid(), ownership, search_path vazio, grants explícitos e ação allowlist.
- Edge Function invitation recebe token em POST, hash SHA-256, valida input e usa RPCs de serviço. Emissão administrativa valida JWT pelo Auth e exige propriedade do evento no banco. Tokens de 32 bytes gerados na Edge, somente hash persistido. O convidado recebe DTO mínimo.
- SQL bloqueia linha do evento nas mutações, depois guest/token/gift, evitando corridas dentro do mesmo evento; PK da reserva garante exclusividade. Reserva e RSVP não são pagamentos.
- Rate limiting persistente via PostgreSQL, sem confiar em IP fornecido pelo cliente; proteção adicional no gateway é gate de produção.
- Mensagens privadas; slug e perfil separado ficaram para versão futura pois não são necessários ao MVP. Não armazenamos e-mail, telefone ou outros dados dos convidados.
- A demo é separada do backend, sem persistência e explicitamente marcada. Datas/local reais aguardam o organizador.

## Gate antes de produção

- [ ] Revisar migration em Supabase staging e funções/roles/grants reais.
- [ ] Confirmar Auth fechado, recuperação segura e origens CORS permitidas.
- [ ] E2E Auth e RSVP em dois navegadores/organizadores; teste de concorrência real.
- [ ] Testar expiração/rotação, rate limiting, dados privados, logs e uploads (quando implementados).
- [ ] Configurar HTTPS, CSP, política de retenção e backups.
- [ ] Confirmar data, local, prazo, tema, convidados e presentes.
- [ ] Publicar e compartilhar links manualmente após validação.
