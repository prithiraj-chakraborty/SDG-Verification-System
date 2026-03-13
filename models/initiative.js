const mongoose = require("mongoose");

const initiativeSchema = new mongoose.Schema({

title:{
type:String,
required:true
},

description:{
type:String,
required:true
},

location:{
type:String,
required:true
},

organization:{
type:mongoose.Schema.Types.ObjectId,
ref:"Organization",
required:true
},

pdfPath:{
type:String,
required:true
},

imagePath:{
type:String,
required:true
},

predictedSDGs:[
{
sdg:String,
score:Number
}
],

confidenceScore:{
type:Number
},

imageDate:{
type:Date
},

imageLatitude:{
type:Number
},

imageLongitude:{
type:Number
},

eventDate:{
type:Date,
required:true
},

verificationStatus:{
type:String,
enum:["verified","rejected","pending","under_review"],
default:"pending"
},

complaints:{
type:Number,
default:0
},

complaintUsers:[
{
type:mongoose.Schema.Types.ObjectId,
ref:"User"
}
],

createdAt:{
type:Date,
default:Date.now
}

});


// Prevent duplicate submissions for same organization on same date
initiativeSchema.index(
{ organization:1, eventDate:1 },
{ unique:true }
);

module.exports = mongoose.model("Initiative", initiativeSchema);