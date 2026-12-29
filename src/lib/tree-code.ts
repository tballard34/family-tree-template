/** A number, `t2718281828`, so the address of a private relative's tree doesn't say whose it is. The build names pages after it too. */
export const treeCode = (id: string) => {
  let n = 7;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return `t${n}`;
};
