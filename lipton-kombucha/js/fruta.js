/* ------------------------------------------------------------------
   Que fruta pertence a cada sabor.

   São as imagens da própria Lipton, recortadas por eles: o fundo é
   transparente a sério (só 31% a 44% dos pixels são opacos). As medidas
   estão aqui porque são pequenas e é isso que manda no tamanho a que a
   fruta pode aparecer sem ficar esborratada — ver factos-e-fontes.md.

   A manga tem duas, que vão alternando pelos bocados.
------------------------------------------------------------------- */

export const FRUTAS = {
  raspberry:  [{ f: 'Raspberry_02.png',        w: 337, h: 379 }],
  strawberry: [{ f: 'strawberry-and-mint.png', w: 137, h: 181 }],
  mango:      [{ f: 'mango-deco.png',          w: 275, h: 275 },
               { f: 'passion-fruit.png',       w: 133, h: 133 }],
};
