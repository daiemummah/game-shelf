export const angleClient=String.raw`
function angleResult(){
 if(!s.result)return '';
 return 'Actual angle '+s.result.degrees+'°. '+s.result.players.map((r,i)=>names[i]+' guessed '+r.guess+'° · '+r.off+'° off · '+r.accuracy+'% accurate').join('. ');
}
function angleGame(){
 const svg=field(160,106,'Estimate the smaller angle between the two rays','#dcebe4');
 const [a,b]=s.rays, cx=80,cy=53;
 const at=(v,r)=>[cx+v[0]*r,cy+v[1]*r];
 const arc='M '+at(a,15).join(' ')+' A 15 15 0 0 1 '+at(b,15).join(' ');
 svgNode('path',{d:arc+' L '+cx+' '+cy+' Z',fill:'#f8ce77'},svg);
 svgNode('path',{d:arc,fill:'none',stroke:'#a16019','stroke-width':1},svg);
 for(const v of s.rays){const [x,y]=at(v,46);svgNode('line',{x1:cx,y1:cy,x2:x,y2:y,stroke:'#244b42','stroke-width':2.5,'stroke-linecap':'round'},svg);}
 svgNode('circle',{cx,cy,r:2.1,fill:'#244b42'},svg);
 if(s.result){box.append(node('p',angleResult()));return;}
 if(s.locked){say('Guess locked. Waiting for your friend.');return;}
 say('Estimate the marked angle in whole degrees.');
 const form=node('form'),label=node('label','Your guess (0–180°) '),input=node('input');
 input.type='number';input.inputMode='numeric';input.min=0;input.max=180;input.step=1;input.required=true;input.style.width='5em';
 label.append(input);form.append(label);const submit=node('button','Lock guess','primary');submit.type='submit';form.append(submit);box.append(form);
 form.onsubmit=e=>{e.preventDefault();if(form.reportValidity())move('guess',input.valueAsNumber);};
}`;
