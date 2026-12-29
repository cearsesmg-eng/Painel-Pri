# Implantação do Painel do PRI

Coordenação de Estudos Assistenciais Regionalizados (SES/SUBR-SIR-DARPS-CEAR).
Hospedagem: GitHub (código), Supabase (banco PostgreSQL e login) e Vercel (site).

Situação em 18/12/2026: banco carregado, cadastro aberto desligado, Site URL definida e site publicado em https://painel-pri.vercel.app. Falta cadastrar os usuários.
Todas as contas devem ser do setor, não pessoais.

## 1. GitHub (código)

1. Criar a conta do setor no GitHub e um repositório **privado** (ex.: `painel-pri`).
2. Enviar o conteúdo desta pasta, exceto o que está no `.gitignore` (`node_modules`, `dist`, `.env`).
3. Conferir que nenhum arquivo contém chave do Supabase. O arquivo `web/.env.example` só tem modelos.

## 2. Supabase (banco e login)

1. Criar a conta do setor e um projeto. Região: **South America (São Paulo)**.
2. Guardar a senha do banco em local seguro do setor. Ela não vai para o site nem para o GitHub.
3. Em **SQL Editor**, executar na ordem, um arquivo por vez:
   1. `supabase/migrations/0001_estrutura.sql`
   2. `supabase/migrations/0002_seguranca_e_fluxo.sql`
   3. `supabase/migrations/0003_funcoes_cear.sql`
   4. `supabase/migrations/0004_permissoes.sql` (acessos da API; projetos novos do Supabase não liberam tabelas automaticamente)
   5. `supabase/carga_inicial.sql` (dados de 2025 e 2026)

   Alternativa para colar no SQL Editor: os arquivos de `supabase/para_colar/`, na ordem de 1 a 5, e depois `0004_permissoes.sql`.
   Instalação nova: executar também `supabase/migrations/0005_feedback_cear.sql` e `0006_observacao_acao.sql`, antes da carga. Quem usar `para_colar/` (carga original de 18/12) executa depois a correção abaixo.

   **Correção de 28/12/2026 no banco já carregado**, um arquivo por vez, nesta ordem, antes de publicar o site novo:
   1. `supabase/correcao-2026-12/1_copia_de_seguranca.sql` (conferir se original e cópia têm a mesma quantidade)
   2. `supabase/correcao-2026-12/2_estrutura.sql`
   3. `supabase/correcao-2026-12/3_dados.sql` (se houver diferença, nada é gravado e a mensagem informa o registro)

   Para desfazer: `supabase/correcao-2026-12/4_restaurar_se_necessario.sql` no banco e, na Vercel, voltar à publicação anterior (Deployments → Promote/Rollback).

   **Observações de 29/12/2026**: executar `supabase/observacoes-2026-12-29/1_observacoes.sql` depois da correção. Para desfazer: `2_desfazer.sql`, na mesma pasta.

   **Metas de 29/12/2026**: executar em seguida `supabase/metas-2026-12-29/1_metas.sql`. Para desfazer: `2_desfazer.sql`, na mesma pasta.
4. Em **Authentication → Sign In / Providers**:
   - desligar **Allow new users to sign up** (não há cadastro aberto);
   - manter **Email** ligado (login por link enviado ao e-mail).
5. Em **Authentication → URL Configuration**, informar em **Site URL** o endereço do site na Vercel (passo 3).
6. Em **Project Settings → API Keys**, copiar a **URL do projeto** e a **chave publicável** (`sb_publishable_...`).
   A chave secreta (`secret` / `service_role`) **nunca** é usada no site, no GitHub ou em arquivos públicos.

### Usuários

1. **Authentication → Users → Invite user**: convidar o e-mail.
2. Primeiro usuário CEAR: no SQL Editor, executar uma vez:
   ```sql
   insert into perfil_usuario(user_id, nome, email, perfil)
   select id, 'Nome do servidor', email, 'cear' from auth.users where email = 'email@saude.mg.gov.br';
   ```
3. Demais usuários: convidar no Supabase e cadastrar o perfil na área da equipe, em **Usuários** (CEAR ou URS).
   Uma conta por URS. Várias URS podem editar a mesma macro, conforme a abrangência.

## 3. Vercel (site)

1. Criar a conta do setor e importar o repositório do GitHub.
2. **Root Directory**: `web`. O arquivo `web/vercel.json` define a compilação (Vite, pasta `dist`).
3. **Environment Variables**:
   - `VITE_SUPABASE_URL` = URL do projeto Supabase
   - `VITE_SUPABASE_CHAVE_PUBLICAVEL` = chave publicável
4. Publicar. Copiar o endereço gerado para o passo 2.5 do Supabase.

## 4. Conferência antes de divulgar

- [ ] Painel público abre sem login e mostra as 16 macros.
- [ ] Relatos com possível dado pessoal não aparecem no público (vista `vw_acao_ciclo_publico`).
- [ ] O público não consegue alterar dados pelas vistas (sem permissão de escrita).
- [ ] Usuário URS só edita as macros da sua abrangência e não aprova.
- [ ] Alteração enviada só aparece no público depois da aprovação da CEAR.
- [ ] Histórico registra quem propôs, quem aprovou e a justificativa.
- [ ] Tela de login não permite criar conta.

A divulgação do endereço público depende de autorização da CEAR.

## 5. Novo ciclo (2027 em diante)

Área da equipe → **Ciclos e anos** → criar o ciclo. O sistema copia o plano vigente e marca as ações como "Em apuração".
A carga de uma nova planilha anual é feita pelo importador (ver `README.md`) até a entrega da importação pela tela.
