// Gera as mãos fora da tela principal: a conta de alguns spots leva até um segundo num celular simples.
importScripts(...['formatos.js', 'equity-data.js', 'engine.js', 'nash-data.js', 'exercises.js'].map(f => f + location.search)); // a mesma versão da página
onmessage = (e) => {
  const { id, kind, args } = e.data;
  try { postMessage({ id, ex: kind === 'daily' ? Exercises.daily(...args) : Exercises.generate(...args) }); }
  catch (err) { postMessage({ id, error: String((err && err.message) || err) }); }
};
