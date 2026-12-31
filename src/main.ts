import './app.js'

const proof = document.querySelector<HTMLDialogElement>('#proof')
proof?.addEventListener('close', () => document.getElementById('proofPage')?.replaceChildren())
proof?.addEventListener('click', event => {
  if (event.target !== proof) return
  const box = proof.getBoundingClientRect()
  if(event.clientX < box.left || event.clientX > box.right ||
     event.clientY < box.top || event.clientY > box.bottom) proof.close()
})
