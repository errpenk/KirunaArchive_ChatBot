  function formatSeenDate(raw){
    if(!raw) return 'Recent';
    const compact=String(raw).trim();
    const simpleMatch=compact.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$/);
    if(simpleMatch){
      const [,yy,mm,dd,hh='00',mi='00',ss='00']=simpleMatch;
      const date=new Date(+yy,+mm-1,+dd,+hh,+mi,+ss);
      return new Intl.DateTimeFormat(undefined,{year:'numeric',month:'short',day:'numeric'}).format(date);
    }
    const match=compact.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
    if(!match) return compact;
    const [,yy,mm,dd,hh,mi,ss]=match;
    const date=new Date(Date.UTC(+yy,+mm-1,+dd,+hh,+mi,+ss));
    return new Intl.DateTimeFormat(undefined,{year:'numeric',month:'short',day:'numeric'}).format(date);
  }

  async function fetchWeakWebSuggestion(question){
    const {response,payload}=await requestAssistantPayload(CHAT_WEAK_WEB_ENDPOINT,{question});
    if(!response.ok) return null;
    const sources=trimSourcesForTurn(payload?.sources,MAX_SOURCE_CARDS);
    if(!sources.length) return null;
    return {question,sources,prompt:buildWeakWebPrompt(question),answer:buildWeakWebAnswer(question,sources)};
  }

  function buildWeakWebPrompt(question){
    return localizeForQuestion(question,{
      zh:'我没有找到强直接答案，但找到了弱相关的 web 线索。要展开看吗？可点 Yes / No，或直接输入。',
      it:'Non ho trovato una risposta diretta forte nell\'archive web, ma ho trovato indizi web più deboli. Vuoi vederli? Usa Yes / No qui sotto oppure scrivi.',
      en:'I could not find a strong direct archive answer, but I found weaker web clues. Show them? Use Yes / No below or type.'
    });
  }

  function buildWeakWebAnswer(question,sources){
    const lead=sources[0];
    const second=sources[1]||null;
    const third=sources[2]||null;
    return localizeForQuestion(question,{
      zh:(()=>{
        let text='这是弱相关 web 结果。最接近的线索是“'+lead.title+'”';
        if(lead.domain) text+='，来源于 '+lead.domain;
        text+='。';
        if(lead.snippet) text+=' '+lead.snippet;
        if(second) text+=' 另一个来源是“'+second.title+'”。';
        if(third) text+=' 还可交叉查看“'+third.title+'”。';
        return text;
      })(),
      it:(()=>{
        let text='Questo è il risultato web più debole. Il lead più vicino è "'+lead.title+'".';
        if(lead.snippet) text+=' '+lead.snippet;
        if(second) text+=' Un\'altra fonte è "'+second.title+'".';
        if(third) text+=' Puoi anche confrontare "'+third.title+'".';
        return text;
      })(),
      en:(()=>{
        let text='This is the weaker web result. The closest lead is "'+lead.title+'".';
        if(lead.snippet) text+=' '+lead.snippet;
        if(second) text+=' Another source is "'+second.title+'".';
        if(third) text+=' You can also cross-check "'+third.title+'".';
        return text;
      })()
    });
  }

  function buildNotFoundMessage(question){
    return localizeForQuestion(question,{
      zh:'我没有找到足够相关的答案。可以补一个年份、地点、人物或主题词。',
      it:'Non ho trovato una risposta affidabile. Prova ad aggiungere anno, luogo, persona o parola chiave.',
      en:'I could not find a reliable answer. Try adding a year, place, person, or topic keyword.'
    });
  }
