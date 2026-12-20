import {Schema,model} from "mongoose";

const schema:Schema=new Schema({
    "YYYMMDDMMHH":{type:String,required:true},
    "html":{type:String,required:true},
    "url":{type:String,required:true}
})



const changeSchema = new Schema({
  url: String,
  oldTs: String,
  newTs: String,
  heading: String,
  changeType: { type: String, enum: ["added", "removed", "modified"] },
  oldText: String,
  newText: String,
  severity: { type: String, enum: ["red", "yellow", "green"] },
});

const Change = model("Change", changeSchema);
const  initial_schema = model("data", schema);
export {Change,initial_schema};