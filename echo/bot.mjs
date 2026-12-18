import {Client,Events,GatewayIntentBits,MessageFlags,SlashCommandBuilder} from 'discord.js'
import {pathToFileURL} from 'node:url'

export const command = new SlashCommandBuilder().setName('echo')
  .setDescription('Ask Veyra privately. Your prompt goes to Groq. Leave out sensitive information.')
  .addStringOption(o=>o.setName('prompt').setDescription('Your question').setRequired(true).setMaxLength(1500))
  .addBooleanOption(o=>o.setName('code').setDescription('Focus on coding and debugging'))

export function handler(env, request=fetch) {
  const cooling = new Set()
  let busy = 0
  return async i=>{
    if (!i.isChatInputCommand() || i.commandName!=='echo' || i.guildId!==env.DISCORD_GUILD_ID) return
    if (busy>=3 || cooling.has(i.user.id))
      return i.reply({content:'Give Echo a few seconds and try again.',flags:MessageFlags.Ephemeral})
    busy++
    cooling.add(i.user.id)
    setTimeout(()=>cooling.delete(i.user.id),15000).unref()
    try {
      await i.deferReply({flags:MessageFlags.Ephemeral})
      const role = i.options.getBoolean('code') ? 'Focus on code. Explain fixes and suggest a test.' : 'Be clear and practical.'
      const response = await request('https://api.groq.com/openai/v1/chat/completions',{
        method:'POST',signal:AbortSignal.timeout(30000),
        headers:{Authorization:'Bearer '+env.GROQ_API_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({model:env.GROQ_MODEL||'llama-3.3-70b-versatile',max_completion_tokens:460,
          messages:[{role:'system',content:'You are Veyra Echo. Keep replies under 1800 characters. '+role},
            {role:'user',content:i.options.getString('prompt',true)}]})
      })
      if (!response.ok) throw Error()
      const answer=(await response.json()).choices[0].message.content.trim()
      if (!answer) throw Error()
      await i.editReply({content:answer.length>2000?answer.slice(0,1998)+'…':answer,allowedMentions:{parse:[]}})
    } catch {
      if(i.deferred) await i.editReply('Echo could not answer. Try again later or ask the server owner to check Groq settings.')
    } finally {busy--}
  }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const env=process.env
  for (const name of ['DISCORD_TOKEN','DISCORD_GUILD_ID','GROQ_API_KEY'])
    if (!env[name]?.trim()) throw Error('Missing '+name)
  const client=new Client({intents:[GatewayIntentBits.Guilds]})
  client.once(Events.ClientReady,async c=>{
    try {
      const guild=await c.guilds.fetch(env.DISCORD_GUILD_ID)
      await guild.commands.create(command.toJSON())
      console.log('Veyra Echo ready')
    } catch {console.error('Check the guild ID and bot installation.');client.destroy();process.exitCode=1}
  })
  const respond=handler(env)
  client.on(Events.InteractionCreate,i=>respond(i).catch(()=>console.error('Discord reply failed')))
  client.on(Events.Error,()=>console.error('Discord connection error'))
  await client.login(env.DISCORD_TOKEN).catch(()=>{console.error('Check Discord token');client.destroy();process.exitCode=1})
}
