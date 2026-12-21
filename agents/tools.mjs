export function basicTools() {
  return [
    {name:"current_time",description:"Get the current UTC timestamp.",effect:"read",schema:{type:"object",properties:{},additionalProperties:false},validate(args){if(!args || typeof args!=="object" || Array.isArray(args) || Object.keys(args).length) throw Error("Invalid arguments");return args;},execute(){return {utc:new Date().toISOString()};}},
    {name:"calculate",description:"Perform arithmetic on two finite numbers.",effect:"read",schema:{type:"object",properties:{a:{type:"number"},b:{type:"number"},operation:{type:"string",enum:["add","subtract","multiply","divide"]}},required:["a","b","operation"],additionalProperties:false},validate(args){if(!args || Array.isArray(args) || Object.keys(args).length!==3 || !Number.isFinite(args.a)||!Number.isFinite(args.b)||!["add","subtract","multiply","divide"].includes(args.operation)) throw Error("Invalid arguments");return args;},execute({a,b,operation}){const value=operation==="add"?a+b:operation==="subtract"?a-b:operation==="multiply"?a*b:a/b;return Number.isFinite(value)?{value}:{error:"Result is not finite"};}}
  ];
}
