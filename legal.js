// Política de privacidade e termos de uso: um texto só para o celular, o Windows e as páginas do site
// (tools/build-web.js gera privacidade.html e termos.html daqui). Mudou o texto? Mude também a data.
const Legal = (() => {
  const VIGENCIA = '27 de dezembro de 2026';
  const PAGINA = 'https://github.com/Lu15Gustavo/poker_trainer-releases/issues';
  const fora = (url, t) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${t}</a>`;

  // c: { responsavel, contato, apple } de src/servidor.js
  const fale = (c) => c.contato ? `<a href="mailto:${c.contato}">${c.contato}</a>` : `a ${fora(PAGINA, 'página de contato do app no GitHub')} (ela é pública: não escreva dados pessoais ali)`;
  const DOCS = {
    privacidade: {
      titulo: 'Política de privacidade', arquivo: 'privacidade.html',
      resumo: ['O app usa seu e-mail para criar a conta e guardar seu progresso.', 'Não vendemos dados, não mostramos anúncios e não usamos rastreadores.', 'O histórico de mãos que você importa é lido no seu aparelho e não é enviado.', 'Você pode baixar seus dados e excluir a conta dentro do próprio app.'],
      partes: (c) => [
        ['Quem cuida dos seus dados', [`O Poker Trainer é feito por ${c.responsavel}, desenvolvedor independente no Brasil, que é o controlador dos dados segundo a Lei Geral de Proteção de Dados (LGPD, Lei 13.709/2018). Para falar sobre privacidade, use ${fale(c)}.`]],
        ['Quais dados usamos', [
          ['<b>Conta:</b> e-mail, um número de identificação e as datas de criação e do último acesso. Se você entra com Google, recebemos também seu nome, usado só para sugerir como o app chama você, e o endereço da sua foto de perfil, que o app não usa. Se entra com Apple, recebemos o e-mail que você escolher compartilhar, que pode ser um endereço oculto criado por ela, e o nome, se ela enviar. Se cria uma conta com e-mail e senha, o servidor guarda só um código gerado a partir da senha: nem nós conseguimos lê-la.',
            '<b>Perfil, no celular:</b> o nome de usuário e a foto que você escolhe entre os desenhos do app, e a data em que você aceitou os termos. Outras pessoas podem ver o nome de usuário e a foto, então não use seu nome completo se não quiser aparecer com ele.',
            '<b>Treino:</b> de cada resposta, a data, o tipo de exercício, o acerto, a nota, a perda estimada, o tempo e o nível, sem as cartas. No celular, também a fila de revisão, que são as mãos que você errou, com as cartas.',
            '<b>Progresso:</b> o nome que você usa no app, o naipe escolhido, as respostas do questionário inicial, fases, rotina, meta, nível e lições já vistas.',
            '<b>Ranking do desafio, se você quiser participar:</b> o dia, seu nome no ranking (no celular, o nome de usuário), o código do grupo, a nota, a perda estimada e o tempo. Quem usa o mesmo código vê esses dados, de hoje e dos dias anteriores.',
            '<b>Amigos, no app de celular, se você quiser:</b> os pedidos de amizade e os números do ranking, que são as fases e estrelas da Jornada, a ficha de cada treino, a sequência do desafio do dia e quantas mãos você jogou e acertou na semana. Os números do ranking ficam na sua conta mesmo que você não tenha amigos no app, e só quem você aceitou como amigo vê esses números, com seu nome de usuário e sua foto. Quem recebe um pedido seu vê o nome e a foto.',
            '<b>Lembrete diário, no app de celular, se você ligar:</b> a hora que você escolheu, o fuso do aparelho, o endereço de aviso que a Apple, o Google, a Mozilla ou a Microsoft dão a ele, o último dia em que o aviso saiu e a última vez que o app abriu nesse aparelho. Um aparelho que não abre o app há 30 dias sai da lista.',
            '<b>Dados técnicos:</b> endereço IP, tipo de aparelho e horário de acesso, que os servidores registram por segurança. O IP e o tipo de aparelho de cada entrada ficam guardados enquanto ela estiver aberta: saem quando você sai da conta ou a exclui.'],
          '<b>O que fica só no seu aparelho:</b> os arquivos de histórico de mãos, as análises feitas com eles e os ajustes de som e de tela. No Windows, também a fila de revisão. Eles só saem dali se você salvar um backup.',
          'Não pedimos CPF, telefone, endereço, localização, contatos nem dados de pagamento.']],
        ['Para que usamos', [
          ['<b>Para o app funcionar:</b> criar a conta, confirmar que o e-mail é seu, guardar o progresso e juntar o celular com o computador. O app só abre com uma conta, então sem estes dados não dá para usá-lo. Base legal: execução do contrato que você aceita nos termos de uso (LGPD, art. 7º, V).',
            '<b>Para o ranking:</b> mostrar o resultado do dia ao seu grupo, só depois que você escreve um código de grupo. Para sair, apague o código na página Conta: seus resultados saem do ranking. Base legal: a mesma.',
            '<b>Para o ranking com amigos:</b> comparar seus números com os de quem você aceitou. Para parar, desfaça a amizade em Perfil, Amigos: vocês deixam de ver os números um do outro na hora. Base legal: a mesma.',
            '<b>Para o lembrete diário:</b> mandar um aviso por dia na hora escolhida, só nos dias em que você ainda não treinou. Ele fica desligado até você ligar, e para desligar basta abrir Perfil, Ajustes. Base legal: seu consentimento (LGPD, art. 7º, I).',
            '<b>Para segurança:</b> evitar abuso, corrigir falhas e proteger as contas. Base legal: legítimo interesse (LGPD, art. 7º, IX).'],
          'Não usamos seus dados para propaganda, não montamos perfil de consumo e não tomamos decisões automáticas que afetem você fora do treino.']],
        ['Com quem os dados passam', [
          ['<b>Supabase:</b> guarda a conta e o progresso, num servidor da Amazon (AWS) em São Paulo.', '<b>Apple e Google:</b> confirmam quem é você, se escolher entrar com um deles. Elas ficam sabendo que você entrou no Poker Trainer e seguem as políticas de privacidade delas.', '<b>Serviço de envio de e-mail, hoje o Gmail, do Google:</b> recebe seu endereço para entregar o código de acesso.', '<b>Serviço de avisos do aparelho (Apple, Google, Mozilla ou Microsoft):</b> entrega o lembrete diário, se você ligar. O aviso sai do servidor vazio, sem nenhum dado seu, e o próprio app escreve a frase.', '<b>GitHub:</b> hospeda o site, o instalador e as atualizações, e registra o IP de quem acessa.'],
          'Não vendemos nem alugamos dados. Podemos entregar informações a uma autoridade quando a lei obrigar.']],
        ['Dados fora do Brasil', ['Essas empresas têm sede ou equipes em outros países, principalmente nos Estados Unidos, e uma parte do tratamento pode acontecer lá: a confirmação feita pela Apple ou pelo Google, a entrega do e-mail, a hospedagem do site e o suporte técnico do servidor. Isso é necessário para cumprir o contrato que você aceita ao criar a conta (LGPD, art. 33, IX).']],
        ['Cookies e dados no aparelho', [
          'O app não cria cookies e não usa ferramentas de propaganda ou de medição. Ele guarda no seu aparelho só o necessário para funcionar: a sessão da conta, para você não entrar toda vez, o progresso, os ajustes, o último jeito de entrar e uma cópia do app para abrir sem internet. Por isso não há aviso de cookies para aceitar.',
          'As páginas de login da Apple e do Google e o servidor de contas podem usar cookies próprios durante a entrada, conforme as regras deles.',
          'Sair da conta encerra a sessão, mas o treino continua guardado neste aparelho até você entrar de novo ou apagar tudo. No celular, a página Conta também tem Sair e apagar deste aparelho.',
          'No celular, limpar os dados deste site no navegador apaga o que está no aparelho. Só tirar o ícone da tela pode não apagar. No Windows, os dados ficam na pasta <b>%APPDATA%\\Poker Trainer</b>, com cópias automáticas dos últimos dias. Desinstalar não apaga essa pasta: se quiser, apague você mesmo.']],
        ['Por quanto tempo guardamos', ['Enquanto a conta existir. Ao excluir a conta, o e-mail, o perfil, as respostas, o progresso, a revisão, o ranking, as amizades e o lembrete são apagados do servidor na hora, e os dados dela somem também do aparelho em que você fez isso. Cópias em outros aparelhos e backups que você salvou continuam com você.', 'Se você pediu um código e não chegou a entrar, o e-mail é apagado em até 31 dias. Registros técnicos e eventuais cópias de segurança, mantidos pelas empresas acima, são apagados depois, nos prazos das políticas delas.']],
        ['Seus direitos', [
          'Pela LGPD (art. 18), você pode confirmar se tratamos seus dados, ver, corrigir, levar para outro serviço, pedir o bloqueio ou a exclusão do que for desnecessário, saber com quem compartilhamos, se opor a um uso, retirar um consentimento e saber o que acontece se não consentir. Dentro do app:',
          ['<b>Ver e levar o treino:</b> em Ajustes (Configurações, no Windows), Salvar backup ou Exportar planilha.', '<b>Corrigir:</b> mude seu nome e sua foto no perfil e, no Windows, seu nome no ranking na página Conta, que vale do dia em que você mudou em diante.', '<b>Apagar:</b> na página Conta, Excluir a conta.'],
          `Para o resto, como uma cópia dos dados da conta e do ranking, use ${fale(c)}. Respondemos em até 15 dias. O app é feito por uma pessoa só e não tem encarregado de dados: este contato faz esse papel. Se não ficar satisfeito, você pode reclamar à Autoridade Nacional de Proteção de Dados, em ${fora('https://www.gov.br/anpd', 'gov.br/anpd')}.`]],
        ['Segurança', ['A comunicação com o servidor é criptografada, e cada conta só lê os próprios dados e o que os amigos e o grupo mostram no ranking. A senha, quando você cria uma, nunca é guardada como você a digitou. Use uma senha que você não usa em outro lugar. Nenhum sistema é infalível: se houver um incidente com risco para você, avisaremos você e a ANPD.']],
        ['Menores de idade', [`O Poker Trainer é só para maiores de 18 anos e não coleta de propósito dados de crianças e adolescentes. Se você é responsável por um menor que criou uma conta, avise por este contato, que apagamos os dados: ${fale(c)}.`]],
        ['Mudanças', ['Se esta política mudar, a data no começo da página muda junto. Mudança importante, como um dado novo ou uma empresa nova, aparece como aviso no app.']],
      ],
    },
    termos: {
      titulo: 'Termos de uso', arquivo: 'termos.html',
      resumo: ['O Poker Trainer é um app de estudo, grátis, sem dinheiro, aposta ou prêmio.', 'É só para maiores de 18 anos.', 'Não use o app durante uma partida a dinheiro.', 'Os cálculos servem para aprender e não garantem resultado em jogo nenhum.'],
      partes: (c) => [
        ['O acordo', [`Estes termos valem entre você e ${c.responsavel}, desenvolvedor do Poker Trainer. Ao entrar no app, você concorda com eles e confirma que leu a política de privacidade. Se não concordar, não use o app.`]],
        ['O que é o app', ['Um treino de decisões de Texas Hold\'em. Você responde mãos de exemplo e vê a conta por trás de cada uma. As fichas, os valores em dólares e os torneios que aparecem são fictícios: não compram nada, não viram dinheiro e não dão prêmio. O app não organiza partidas, não recebe apostas e não leva você a sites de jogo.']],
        ['Quem pode usar', ['Só pessoas com 18 anos ou mais. Ao entrar, você declara que tem essa idade.']],
        ['Sua conta', [`Você entra com ${c.apple === false ? '' : 'Apple, '}Google ou e-mail. No celular, a conta de e-mail tem uma senha; no Windows, o app manda um código. Cuide da senha e do seu e-mail, porque quem abre seu e-mail consegue abrir sua conta. Use um e-mail seu e não passe a conta para outra pessoa. Se notar um acesso estranho, avise por este contato: ${fale(c)}.`]],
        ['O que não pode', [[
          'Usar o app como ajuda durante uma partida valendo dinheiro. A maioria dos sites proíbe e pode bloquear sua conta lá.',
          'Tentar entrar na conta de outra pessoa, derrubar o serviço ou tirar dados dele com robôs.',
          'Usar nome ofensivo ou se passar por outra pessoa no nome de usuário ou no ranking, ou insistir em pedidos de amizade para incomodar alguém.',
          'Copiar, vender ou distribuir o app ou partes dele sem autorização.'],
          '<b>Quem descumprir estes pontos pode perder o acesso à conta.</b> Quando for possível, avisamos antes. Se o acesso for bloqueado, você pode pedir uma nova análise pelo contato destes termos e receber uma cópia dos seus dados.']],
        ['Os cálculos são para estudo', ['As respostas vêm de cálculos de probabilidade e de estratégias simplificadas, feitas para ensinar. Podem ter erros e não são recomendação para jogar. Poker a dinheiro envolve risco de perda, e acertar no treino não garante ganhar numa mesa.']],
        ['Jogo com responsabilidade', ['Se o jogo deixou de ser diversão, se você joga para recuperar perdas ou esconde quanto gasta, procure ajuda. O CVV atende de graça, 24 horas, pelo telefone 188 e em <a href="https://cvv.org.br" target="_blank" rel="noopener noreferrer">cvv.org.br</a>. Os Jogadores Anônimos têm grupos em todo o país, e o SUS atende pelos CAPS.']],
        ['Preço', ['O app é grátis e não tem compras. Se um dia houver uma parte paga, ela virá com preço claro e só será cobrada de quem escolher.']],
        ['De quem é o quê', ['O app, os textos, os desenhos e o mascote Leke são do desenvolvedor. Você recebe uma licença pessoal e gratuita para usar. Os dados do seu treino são seus. Apple, Google, PokerStars, GGPoker e outras marcas citadas são dos seus donos, e o app não tem ligação com eles.']],
        ['Mudanças, falhas e fim do serviço', ['O app muda com o tempo e pode ficar fora do ar. Salve um backup de vez em quando. Se o serviço de contas for encerrado, avisaremos no app com pelo menos 30 dias, para você baixar seus dados.']],
        ['Sair', ['Você pode parar de usar quando quiser e excluir a conta na página Conta, que fica em Ajustes no celular e no menu do seu nome no Windows. A exclusão é definitiva.']],
        ['Responsabilidade', ['<b>O app é grátis e é um material de estudo: o desenvolvedor não responde por dinheiro ganho ou perdido em jogos nem por decisões tomadas com base no treino.</b> Também não promete que o app funcione sem interrupção ou sem erros. Nada aqui afasta a responsabilidade prevista em lei nem os direitos que o Código de Defesa do Consumidor garante a você.']],
        ['Lei e foro', ['Vale a lei brasileira. Qualquer questão pode ser levada ao foro da cidade onde você mora.']],
        ['Mudanças nestes termos e contato', [`Se os termos mudarem, a data no começo da página muda e o app avisa você. Dúvidas: ${fale(c)}.`]],
      ],
    },
  };

  const bloco = (x) => Array.isArray(x) ? `<ul>${x.map(t => `<li>${t}</li>`).join('')}</ul>` : `<p>${x}</p>`;
  // O texto pronto para entrar numa folha do app ou na página do site (sem o título, que é de quem chama)
  function html(id, c = {}) {
    const d = DOCS[id], cfg = { responsavel: c.responsavel || 'o desenvolvedor do app', contato: c.contato || '', apple: c.apple };
    return `<p class="lg-data">Vale desde ${VIGENCIA}.</p><section class="lg-resumo"><h2>Em resumo</h2>${bloco(d.resumo)}</section>${d.partes(cfg).map(([t, ps], i) => `<h2>${i + 1}. ${t}</h2>${ps.map(bloco).join('')}`).join('')}`;
  }
  // Os textos mudaram desde a última vez que a conta foi aberta neste aparelho? Quem acabou de entrar já viu os novos
  function novidade() { try { const v = localStorage.getItem('pt-termos'); localStorage.setItem('pt-termos', VIGENCIA); return !!v && v !== VIGENCIA; } catch (_) { return false; } }
  return { VIGENCIA, novidade, html, ids: Object.keys(DOCS), titulo: (id) => DOCS[id].titulo, arquivo: (id) => DOCS[id].arquivo };
})();
if (typeof module !== 'undefined') module.exports = Legal;
