const ERRORS = {
  'Invalid login credentials': 'E-mail ou senha incorretos.',
  'User already registered': 'Já existe uma conta com esse e-mail. Use "Entrar".',
  'Email not confirmed': 'Confirme seu e-mail pelo link que enviamos antes de entrar.',
  'New password should be different from the old password.': 'A senha nova precisa ser diferente da atual.',
}

export function authError(msg = '') {
  if (ERRORS[msg]) return ERRORS[msg]
  if (/at least 6/i.test(msg)) return 'A senha precisa ter pelo menos 6 caracteres.'
  if (/rate limit|only request this after|security purposes/i.test(msg)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.'
  if (/expired|invalid.*(token|link)|otp/i.test(msg)) return 'Esse link venceu. Peça outro.'
  if (/provider is not enabled|unsupported provider/i.test(msg)) return 'Entrar com Google ainda não está disponível. Use e-mail e senha por enquanto.'
  if (/fetch|network/i.test(msg)) return 'Sem internet. Tente de novo quando conectar.'
  return msg
}
