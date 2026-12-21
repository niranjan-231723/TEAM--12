import mongoose from 'mongoose';
const schema = new mongoose.Schema({ owner:{type:String,required:true}, repo:{type:String,required:true},
  issueNumber:{type:Number,required:true}, results:{type:mongoose.Schema.Types.Mixed,required:true} }, {timestamps:true});
export default mongoose.model('Comparison', schema);
