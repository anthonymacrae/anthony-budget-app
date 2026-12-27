/* Macrae Health — programme library and set-by-set workout runner */
(() => {
  const SAMPLE = {
    name: "Four-Day Muscle Growth",
    description: "Four-day split alternating strength and hypertrophy emphasis.",
    days: [
      {title:"Day 1 – Upper Body", emphasis:"strength", focus:"Push emphasis", exercises:[
        {name:"Bench press",sets:5,reps:"5"},{name:"Overhead press",sets:4,reps:"6"},{name:"Barbell row",sets:4,reps:"6"},{name:"Lat pulldown",sets:3,reps:"8-10"},{name:"Barbell curl",sets:3,reps:"8-10"},{name:"Triceps rope pushdown",sets:3,reps:"8-10"}
      ]},
      {title:"Day 2 – Lower Body", emphasis:"strength", focus:"Quad focus", exercises:[
        {name:"Front squat",sets:5,reps:"5"},{name:"Leg press",sets:4,reps:"8"},{name:"Romanian deadlift",sets:4,reps:"6"},{name:"Quad isolation",sets:3,reps:"8-10"},{name:"Calf raises",sets:4,reps:"10"}
      ]},
      {title:"Day 3 – Upper Body", emphasis:"hypertrophy", focus:"Pull emphasis", exercises:[
        {name:"Pull-up",sets:4,reps:"8"},{name:"Barbell row",sets:4,reps:"10"},{name:"Bench press",sets:3,reps:"12"},{name:"Chest fly",sets:3,reps:"12-15"},{name:"Lateral raises",sets:4,reps:"12-15"},{name:"Dumbbell curl",sets:3,reps:"12-15"},{name:"Triceps pushdown",sets:3,reps:"12-15"}
      ]},
      {title:"Day 4 – Lower Body", emphasis:"hypertrophy", focus:"Hamstrings / glutes", exercises:[
        {name:"Deadlift",sets:3,reps:"6"},{name:"Squats",sets:3,reps:"10"},{name:"Lying leg curl",sets:4,reps:"10-12"},{name:"Calf raises",sets:4,reps:"10"}
      ]}
    ]
  };
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const db = () => window.db || window.macraeDb || null;
  let currentProgram = null, currentDay = null, currentSession = null, currentExerciseRows = [], currentStartedAt = null;
  function showStatus(message){const el=$("programmeStatus");if(el){el.textContent=message;el.classList.remove("hidden");}}
  function parseReps(value){const m=String(value??"8").match(/(\d+)\s*(?:-|–|to)\s*(\d+)?/i);return m?{min:Number(m[1]),max:Number(m[2]||m[1])}:{min:Number(value)||8,max:Number(value)||8};}
  function normaliseProgram(raw){
    if(!raw || !Array.isArray(raw.days) || !raw.days.length) throw new Error("Add at least one training day.");
    return {name:String(raw.name||$("newProgrammeName").value||"My programme").trim(),description:String(raw.description||$("newProgrammeDescription").value||"").trim(),days:raw.days.map((d,i)=>{
      if(!Array.isArray(d.exercises)||!d.exercises.length) throw new Error("Every training day needs at least one exercise.");
      return {title:String(d.title||"Day "+(i+1)),emphasis:["strength","hypertrophy","endurance","mixed"].includes(String(d.emphasis).toLowerCase())?String(d.emphasis).toLowerCase():"mixed",focus:String(d.focus||""),exercises:d.exercises.map((e,j)=>{const r=parseReps(e.reps??e.reps_min??8);return {name:String(e.name||e.exercise_name||"").trim(),sets:Number(e.sets)||3,reps_min:Number(e.reps_min)||r.min,reps_max:Number(e.reps_max)||r.max,rest_seconds:Number(e.rest_seconds)||null,notes:String(e.notes||"") ,sort_order:j};}).filter(e=>e.name) };
    })};
  }
  async function saveProgram(raw, source="manual", active=false){
    const client=db(); if(!client) throw new Error("App database is not ready.");
    const p=normaliseProgram(raw);
    const inserted=await client.from("training_programs").insert({name:p.name,description:p.description||null,source_type:source,is_active:active}).select().single();
    if(inserted.error) throw inserted.error;
    try{
      for(let i=0;i<p.days.length;i++){
        const d=p.days[i];
        const day=await client.from("training_program_days").insert({program_id:inserted.data.id,day_number:i+1,title:d.title,emphasis:d.emphasis,focus:d.focus||null,sort_order:i}).select().single();
        if(day.error) throw day.error;
        const exercises=d.exercises.map(e=>({program_day_id:day.data.id,exercise_name:e.name,sets:e.sets,reps_min:e.reps_min,reps_max:e.reps_max,rest_seconds:e.rest_seconds,notes:e.notes||null,sort_order:e.sort_order}));
        const saved=await client.from("training_program_exercises").insert(exercises);
        if(saved.error) throw saved.error;
      }
    }catch(err){await client.from("training_programs").delete().eq("id",inserted.data.id);throw err;}
    return inserted.data;
  }
  async function ensureStarterProgram(){
    const client=db();
    const q=await client.from("training_programs").select("id").limit(1);
    if(q.error) throw q.error;
    if(!q.data?.length){await saveProgram(SAMPLE,"photo",true);}
  }
  async function loadProgrammes(){
    const client=db(); if(!client || !$("programmeList")) return;
    try{
      await ensureStarterProgram();
      const {data,error}=await client.from("training_programs").select("*").order("created_at",{ascending:false});
      if(error) throw error;
      let active=data.find(p=>p.is_active); if(!active&&data.length){const activate=await client.from("training_programs").update({is_active:true}).eq("id",data[0].id);if(activate.error)throw activate.error;data[0].is_active=true;active=data[0];} currentProgram=active||data[0]||null;
      $("programmeSummary").innerHTML='<div class="tile"><span>Saved programmes</span><strong>'+data.length+'</strong><span>Your routine library</span></div><div class="tile"><span>Active programme</span><strong style="font-size:1rem">'+esc(currentProgram?.name||"None")+'</strong><span>One active at a time</span></div>';
      $("programmeList").innerHTML=data.length?data.map(p=>'<div class="program-card"><div style="display:flex;justify-content:space-between;gap:10px;align-items:start"><div><h3>'+esc(p.name)+'</h3><div class="muted">'+esc(p.description||"")+'</div></div>'+(p.is_active?'<span class="badge">ACTIVE</span>':'')+'</div><div class="actions"><button class="secondary" data-open-program="'+p.id+'">View days</button>'+(p.is_active?'':'<button data-activate-program="'+p.id+'">Make active</button>')+'<button class="danger" data-delete-program="'+p.id+'">Delete</button></div></div>').join(""):"No programmes saved yet.";
      if(currentProgram) await openProgram(currentProgram.id);
    }catch(e){$("programmeList").textContent="Could not load programmes: "+e.message;}
  }
  async function openProgram(id){
    const client=db();const {data:program,error}=await client.from("training_programs").select("*").eq("id",id).single();if(error)throw error;
    const {data:days,error:dayError}=await client.from("training_program_days").select("*").eq("program_id",id).order("sort_order");if(dayError)throw dayError;
    currentProgram=program;
    const ids=days.map(d=>d.id);let exercises=[];
    if(ids.length){const q=await client.from("training_program_exercises").select("*").in("program_day_id",ids).order("sort_order");if(q.error)throw q.error;exercises=q.data||[];}
    $("programmeDayPanel").classList.remove("hidden");
    $("programmeDayHeading").textContent=program.name+" · Training days";
    $("programmeDayExercises").innerHTML=days.map(d=>'<div class="program-day"><strong>'+esc(d.title)+'</strong><div class="muted">'+esc(d.emphasis)+' · '+esc(d.focus||"")+'</div>'+(exercises.filter(e=>e.program_day_id===d.id).map(e=>'<div class="program-exercise"><span>'+esc(e.exercise_name)+'</span><b>'+e.sets+' × '+(e.reps_min===e.reps_max?e.reps_min:e.reps_min+"–"+e.reps_max)+'</b></div>').join(""))+'<button data-start-program-day="'+d.id+'" data-program-id="'+program.id+'">Start this day</button></div>').join("");
  }
  async function activateProgram(id){
    const client=db();
    const {error:offError}=await client.from("training_programs").update({is_active:false}).eq("is_active",true);if(offError)throw offError;
    const {error}=await client.from("training_programs").update({is_active:true}).eq("id",id);if(error)throw error;
    showStatus("Programme activated.");await loadProgrammes();
  }
  async function startDay(programId,dayId){
    const client=db();
    const {data:day,error}=await client.from("training_program_days").select("*").eq("id",dayId).single();if(error)throw error;
    const {data:exercises,error:exError}=await client.from("training_program_exercises").select("*").eq("program_day_id",dayId).order("sort_order");if(exError)throw exError;
    const {data:session,error:sessionError}=await client.from("workout_sessions").insert({workout_date:new Date().toISOString().slice(0,10),workout_name:day.title,duration_minutes:null,notes:"Started from training programme: "+programId,program_id:programId,program_day_id:dayId}).select().single();if(sessionError)throw sessionError;
    currentSession=session;currentDay=day;currentStartedAt=Date.now();
    currentExerciseRows=[];
    for(const e of exercises){
      const old=await client.from("workout_exercises").select("id,weight_kg,created_at").eq("exercise_name",e.exercise_name).order("created_at",{ascending:false}).limit(1);
      const previous=old.data?.[0]?.weight_kg??null;
      let suggested=previous;
      if(old.data?.[0]?.id&&previous!==null){
        const priorSets=await client.from("workout_set_logs").select("reps,weight_kg").eq("workout_exercise_id",old.data[0].id).order("set_number");
        const prior=priorSets.data||[];
        if(prior.length>=e.sets&&prior.slice(0,e.sets).every(x=>Number(x.reps)>=e.reps_max)) suggested=Math.round((Number(previous)*1.025)/0.5)*0.5;
      }
      const saved=await client.from("workout_exercises").insert({session_id:session.id,exercise_name:e.exercise_name,sets:e.sets,reps:e.reps_max,weight_kg:previous,notes:"Programme target: "+e.sets+" sets × "+e.reps_min+"–"+e.reps_max+" reps",program_exercise_id:e.id}).select().single();
      if(saved.error)throw saved.error;
      currentExerciseRows.push({definition:e,record:saved.data,previous,suggested});
    }
    renderActiveWorkout();
    showStatus("Workout started. Log each set as you complete it.");
  }
  function renderActiveWorkout(){
    $("activeWorkoutPanel").classList.remove("hidden");
    $("activeWorkoutHeading").textContent=currentDay.title+" · "+currentSession.workout_date;
    $("activeWorkoutExercises").innerHTML=currentExerciseRows.map(({definition:e,record:r,previous,suggested})=>'<div class="program-day"><strong>'+esc(e.exercise_name)+'</strong><div class="muted">'+e.sets+' sets · '+e.reps_min+(e.reps_max!==e.reps_min?"–"+e.reps_max:"")+' reps'+(previous!==null?' · last '+previous+' kg · suggested '+(suggested??previous)+' kg':'')+'</div>'+Array.from({length:e.sets},(_,i)=>'<div class="set-row"><strong>Set '+(i+1)+'</strong><div><label>Weight kg</label><input type="number" min="0" step=".25" id="w-'+r.id+'-'+(i+1)+'" value="'+(suggested??"")+'"></div><div><label>Reps</label><input type="number" min="1" step="1" id="r-'+r.id+'-'+(i+1)+'" value="'+e.reps_max+'"></div><button class="secondary" data-save-set="'+r.id+'" data-set-number="'+(i+1)+'">Save</button></div>').join("")+'</div>').join("");
  }
  async function saveSet(exerciseId,setNumber){
    const client=db(),weight=$("w-"+exerciseId+"-"+setNumber).value,reps=$("r-"+exerciseId+"-"+setNumber).value;
    if(!reps||Number(reps)<1)throw new Error("Enter the repetitions completed.");
    const result=await client.from("workout_set_logs").upsert({workout_exercise_id:exerciseId,set_number:setNumber,reps:Number(reps),weight_kg:weight===""?null:Number(weight),completed_at:new Date().toISOString()},{onConflict:"workout_exercise_id,set_number"});
    if(result.error)throw result.error;
    const exerciseUpdate=await client.from("workout_exercises").update({weight_kg:weight===""?null:Number(weight),reps:Number(reps)}).eq("id",exerciseId);
    if(exerciseUpdate.error)throw exerciseUpdate.error;
    const ex=currentExerciseRows.find(x=>x.record.id===exerciseId);
    if(ex){const all=await client.from("workout_set_logs").select("set_number,reps,weight_kg").eq("workout_exercise_id",exerciseId);const rows=all.data||[];if(rows.length===ex.definition.sets&&rows.every(x=>x.reps>=ex.definition.reps_max)){const max=Math.max(...rows.map(x=>Number(x.weight_kg)||0));showStatus("Set saved. All target reps achieved — next time consider a small increase from "+max+" kg if technique stayed controlled.");}else showStatus("Set "+setNumber+" saved.");}
  }
  async function finishWorkout(){
    if(!currentSession)return;
    const client=db();
    const duration=Math.max(1,Math.round((Date.now()-(currentStartedAt||Date.now()))/60000));const {error}=await client.from("workout_sessions").update({duration_minutes:duration}).eq("id",currentSession.id);if(error)throw error;
    $("activeWorkoutPanel").classList.add("hidden");currentSession=null;currentDay=null;currentExerciseRows=[];
    showStatus("Workout saved. Your set records are in your workout history.");
    if(typeof window.loadAll==="function") await window.loadAll();
  }
  function template(){ $("newProgrammeName").value=SAMPLE.name;$("newProgrammeDescription").value=SAMPLE.description;$("programmeJson").value=JSON.stringify({days:SAMPLE.days},null,2); }
  async function saveFromEditor(){
    try{const raw=JSON.parse($("programmeJson").value);raw.name=$("newProgrammeName").value;raw.description=$("newProgrammeDescription").value;await saveProgram(raw);$("newProgrammeName").value="";$("newProgrammeDescription").value="";$("programmeJson").value="";showStatus("Programme saved to your library.");await loadProgrammes();}
    catch(e){showStatus("Could not save programme: "+e.message);}
  }
  document.addEventListener("click",async e=>{
    const b=e.target.closest("button");if(!b)return;
    try{
      if(b.id==="programmeTemplate")template();
      if(b.id==="programmeSave")await saveFromEditor();
      if(b.dataset.activateProgram)await activateProgram(b.dataset.activateProgram);
      if(b.dataset.openProgram)await openProgram(b.dataset.openProgram);
      if(b.dataset.deleteProgram&&confirm("Delete this programme? Completed workout history will be kept.")){const {error}=await db().from("training_programs").delete().eq("id",b.dataset.deleteProgram);if(error)throw error;await loadProgrammes();}
      if(b.dataset.startProgramDay)await startDay(b.dataset.programId,b.dataset.startProgramDay);
      if(b.dataset.saveSet)await saveSet(b.dataset.saveSet,Number(b.dataset.setNumber));
      if(b.id==="finishProgramWorkout")await finishWorkout();
    }catch(err){showStatus("Action could not be completed: "+err.message);}
  });
  window.loadTrainingProgrammes=loadProgrammes;
})();