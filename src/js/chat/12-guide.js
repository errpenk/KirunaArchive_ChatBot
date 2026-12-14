
// Let the active progress bar keep time so switching tabs or pausing stays in sync.
{
  const guide=document.querySelector('.chat-page-guide');
  if(guide){
    const steps=Array.from(guide.querySelectorAll('.guide-step'));
    const controls=Array.from(guide.querySelectorAll('.guide-controls button'));
    const toggle=guide.querySelector('.guide-label');
    const counter=guide.querySelector('.guide-label b');
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    let current=0;

    // Reveal whole letters even with proportional fonts.
    const query=guide.querySelector('.guide-query span');
    query.replaceChildren(...Array.from(query.textContent,(letter,index)=>{
      const glyph=document.createElement('span');
      glyph.textContent=letter;
      glyph.style.setProperty('--letter',index);
      return glyph;
    }));

    function selectStep(index){
      steps[current].hidden=true;
      controls[current].removeAttribute('aria-current');
      current=index;
      guide.dataset.step=String(index+1);
      counter.textContent=String(index+1).padStart(2,'0');
      controls[index].setAttribute('aria-current','step');
      steps[index].hidden=false;
    }

    function pauseGuide(paused){
      guide.classList.toggle('is-paused',paused);
      const label=paused?'Play guide':'Pause guide';
      toggle.setAttribute('aria-label',label);
    }

    for(const [index,control] of controls.entries()){
      control.addEventListener('click',()=>{
        pauseGuide(true);
        selectStep(index);
      });
    }
    toggle.addEventListener('click',()=>pauseGuide(!guide.classList.contains('is-paused')));
    guide.addEventListener('animationend',event=>{
      if(event.animationName==='guideProgress' && event.target===controls[current]){
        selectStep((current+1)%steps.length);
      }
    });
    pauseGuide(motion.matches);
    motion.addEventListener?.('change',()=>pauseGuide(motion.matches));
  }
}
