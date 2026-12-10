import { Link } from 'react-router-dom'

const UPDATED = '10 de dezembro de 2026'

const PRIVACY = [
  ['O que guardamos', [
    'Seu nome, e-mail e foto de perfil. Se você entra com o Google, recebemos só o nome, o e-mail e a foto da sua conta Google.',
    'O que você cria no app: metas, dias marcados, anotações, fotos, posts, comentários, reações, projetos, grupos e quem você segue.',
    'Preferências do app e, se você ligar, a inscrição para receber notificações neste aparelho.',
  ]],
  ['Para que usamos', [
    'Só para o app funcionar: mostrar suas metas, calcular sua evolução, montar o feed e o ranking dos grupos e mandar os lembretes que você ligou.',
    'Não vendemos seus dados, não mostramos anúncios e não usamos seus dados para outra finalidade.',
  ]],
  ['Quem vê', [
    'Metas ocultas só você vê.',
    'O resto aparece para as pessoas dos seus grupos e para quem segue você e é seguido de volta.',
    'Os dados ficam guardados no Supabase e o site é servido pela Vercel, que só processam os dados para o app funcionar.',
  ]],
  ['Seus direitos', [
    'Você pode editar ou apagar suas metas, posts e comentários a qualquer momento pelo próprio app.',
    'Para apagar sua conta e todos os seus dados, fale com o suporte pelo e-mail mostrado na tela de permissão do Google ou peça para o responsável pelo app. Apagamos tudo em até 30 dias.',
  ]],
]

const TERMS = [
  ['Uso do app', [
    'O Metas com Amigos é um app gratuito para acompanhar metas pessoais e de grupo com amigos.',
    'Você é responsável pelo que publica. Não poste conteúdo ilegal, ofensivo ou de outras pessoas sem permissão.',
    'Administradores de grupo podem remover membros e invalidar dias marcados nas metas do grupo, sempre com justificativa.',
  ]],
  ['Conta', [
    'Mantenha seu acesso seguro. Contas usadas para abuso podem ser bloqueadas.',
    'O app pode mudar ou sair do ar. Quando der, avisamos antes.',
  ]],
  ['Privacidade', ['Como cuidamos dos seus dados está na Política de Privacidade.']],
]

export default function Legal({ kind }) {
  const privacy = kind === 'privacidade'
  const sections = privacy ? PRIVACY : TERMS
  return (
    <div className="legal">
      <Link to="/" className="legal-brand">
        <img src="/icon-192.png" alt="" width="40" height="40" /> Metas com Amigos
      </Link>
      <h1>{privacy ? 'Política de Privacidade' : 'Termos de Uso'}</h1>
      <p className="muted small">Atualizado em {UPDATED}.</p>
      {sections.map(([title, items]) => (
        <section key={title} className="card">
          <h3>{title}</h3>
          <ul>
            {items.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      ))}
      <p className="muted small">
        {privacy ? <Link to="/termos">Termos de Uso</Link> : <Link to="/privacidade">Política de Privacidade</Link>} · <Link to="/">Voltar ao app</Link>
      </p>
    </div>
  )
}
