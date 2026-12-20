import mongoose  from "mongoose";
import {initial_schema,Change} from  "./user_model.js"

const connection_string:string="";

mongoose.connect(connection_string).then(()=>console.log("connection successful")).catch((e)=>console.log(e));

const PAGE = "leetcode.com";

const params = new URLSearchParams({
  url: PAGE,
  output: "json",
  fl: "timestamp", 
  filter: "statuscode:200",
  collapse: "digest",
});

const address = "http://web.archive.org/cdx/search/cdx?" + params;
console.log(address); 


const res = await fetch(address);
const data = await res.json();
console.log(data);

const timestamps: string[] = data.slice(1).map((row:string[]) => row[0]);
console.log(timestamps.length, "versions, oldest", timestamps[0], "newest", timestamps[timestamps.length - 1]);


