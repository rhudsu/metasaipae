// Imitação de @zeppos/zml/base-page: o request vai para o "celular" falso do harness.
export const BasePage = (cfg) => ({
  ...cfg,
  request(req) {
    return window.__sim.request(req)
  }
})
