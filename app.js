const express = require("express");
const app = express();
const port = 3000;

const mongoose = require("mongoose");
const ejsMate = require("ejs-mate");

const session = require("express-session");
const flash = require("connect-flash");

const passport = require("passport");
const LocalStrategy = require("passport-local");
const multer = require("multer");
const fs = require("fs");
const axios = require("axios");
const exifParser = require("exif-parser");
const pdfParse = require("pdf-parse");
const { isLoggedIn } = require("./middleware");
const User = require("./models/user");
const Organization = require("./models/orgDetails");
const Initiative = require("./models/initiative");
const { extractTextFromPDF } = require("./utils/pdfUtils");

require("dotenv").config();

const MONGO_URL ="mongodb://127.0.0.1:27017/sdgHackathon";

app.engine("ejs", ejsMate);
app.set("view engine", "ejs");
app.set("views", "./views");

app.use(express.static("public"));
app.use("/uploads", express.static("uploads"));
app.use(express.urlencoded({ extended: true }));

const storage = multer.diskStorage({
    destination:function(req,file,cb){
        cb(null,"uploads/");
    },
    filename:function(req,file,cb){
        cb(null,Date.now() + "-" + file.originalname);
    }
});

const upload = multer({ storage });


/* ---------------- MongoDB Connection ---------------- */

async function main(){
    await mongoose.connect(MONGO_URL);
}

main()
.then(()=> console.log("Connected to MongoDB"))
.catch(err => console.log(err));


/* ---------------- Session Store ---------------- */
app.use(session({
    secret: "mysupersecret",
    resave:false,
    saveUninitialized:false,
    cookie:{
        maxAge:1000 * 60 * 60 * 24 * 7,
        httpOnly:true
    }
}));


/* ---------------- Passport Setup ---------------- */

app.use(passport.initialize());
app.use(passport.session());

passport.use(new LocalStrategy(User.authenticate()));

passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());


/* ---------------- Flash Messages ---------------- */

app.use(flash());

app.use((req,res,next)=>{
    res.locals.success = req.flash("success");
    res.locals.error = req.flash("error");
    res.locals.currentUser = req.user;
    next();
});


/* ---------------- Routes ---------------- */

app.get("/",(req,res)=>{
    res.render("templates/root");
});

app.get("/about",(req,res)=>{
    res.render("templates/about");
});

app.get("/dashboard",isLoggedIn,(req,res)=>{
    res.render("templates/dashboard",{user:req.user, showGoof:true});
});


/* ---------------- Signup ---------------- */

app.get("/signup",(req,res)=>{
    res.render("templates/signup");
});

app.post("/signup", async (req,res) => {

    try{

        let {username,email,password,role,organization} = req.body;

const newUser = new User({
    username,
    email,
    role,
    organization: role === "orgAdmin" ? organization : null
});

        await User.register(newUser,password);

        req.flash("success","Account created successfully! Please login.");

        res.redirect("/login");

    }catch(err){

        console.log(err);
        req.flash("error","Signup failed");

        res.redirect("/signup");
    }

});


/* ---------------- Login ---------------- */

app.get("/login",(req,res)=>{
    res.render("templates/login");
});

app.post("/login",
passport.authenticate("local",{
    failureRedirect:"/login",
    failureFlash:true
}),
(req,res)=>{
    res.redirect("/dashboard");
}); 


/* ---------------- Logout ---------------- */

app.get("/logout",(req,res)=>{
    req.logout(()=>{
        res.redirect("/login");
    });
});


/* ---------------- Organization info update ---------------- */

app.get("/organization/setup", isLoggedIn, async (req,res)=>{

    console.log("Current User:", req.user);

    const existingOrg = await Organization.findOne({ admin:req.user._id });

    if(existingOrg){
        return res.redirect("/organization/profile");
    }

    res.render("templates/orgDetails",{
        user:req.user
    });
});

app.post("/organization/setup", isLoggedIn, async(req,res)=>{

    const existingOrg = await Organization.findOne({ admin:req.user._id });

    if(existingOrg){
        return res.redirect("/organization/profile");
    }

    const org = new Organization({
        name:req.body.organizationName,
        admin:req.user._id,
        type:req.body.type,
        state:req.body.state,
        district:req.body.district,
        address:req.body.address,
        contact:req.body.contact,
        website:req.body.website,
        sdgFocus:req.body.sdgFocus,
        description:req.body.description
    });

    await org.save();

    res.redirect("/organization/profile");

});

app.get("/organization/profile", isLoggedIn, async(req,res)=>{

    const org = await Organization.findOne({ admin:req.user._id });

    if(!org){
        return res.redirect("/organization/setup");
    }

    res.render("templates/orgProfile",{org});

});

app.get("/organization/edit", isLoggedIn, async (req,res)=>{

    const org = await Organization.findOne({ admin:req.user._id });

    if(!org){
        return res.redirect("/organization/setup");
    }

    res.render("templates/orgEdit",{org});

});

app.post("/organization/update", isLoggedIn, async (req,res)=>{

    const updatedOrg = await Organization.findOneAndUpdate(
        { admin:req.user._id },
        req.body,
        { new:true }
    );

    await User.findByIdAndUpdate(req.user._id,{
        organization: updatedOrg.name
    });

    res.redirect("/organization/profile");

});

/* ---------------- upload form ---------------- */


async function getSDGPrediction(text){

const response = await axios.post(
"http://localhost:5000/predict",
{ text }
);

return response.data;

}

function extractImageMetadata(imagePath){

const buffer = fs.readFileSync(imagePath);

const parser = exifParser.create(buffer);

const result = parser.parse();

return {

date: result.tags.CreateDate,

lat: result.tags.GPSLatitude,

lng: result.tags.GPSLongitude

};

}

async function verifyInitiative(text, imageData, userId){

// 📆 Extract date from PDF text
const dateRegex = /(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{4})|(\d{4}[\/\-\.]\d{1,2}[\/\-\.]\d{1,2})/g;

const matches = text.match(dateRegex);

let reportDate = null;

if(matches?.length > 0){

const rawDate = matches[0].replace(/[\.\-]/g,'/');

const parts = rawDate.split('/');

reportDate = parts[2].length === 4
? new Date(`${parts[2]}-${parts[1]}-${parts[0]}`)
: new Date(`${parts[0]}-${parts[1]}-${parts[2]}`);

}

// ❌ No valid date in PDF
if(!reportDate || isNaN(reportDate.getTime())){
return {
verified:false,
reason:"No valid date detected in PDF",
reportDate:null
};
}

// Normalize date
const eventDate = new Date(reportDate.toDateString());

const startOfDay = new Date(eventDate);
startOfDay.setHours(0,0,0,0);

const endOfDay = new Date(eventDate);
endOfDay.setHours(23,59,59,999);


// 🔎 Duplicate submission check
const duplicate = await Initiative.findOne({
organization:userId,
eventDate:{ $gte:startOfDay, $lte:endOfDay }
});

if(duplicate){
return {
verified:false,
reason:"Duplicate report for this date",
reportDate
};
}


// 📷 Image date verification
let dateVerified = false;

if(imageData?.date && reportDate){

const imgDate = new Date(imageData.date * 1000);

const diff = Math.abs(imgDate - reportDate);

const oneDay = 24 * 60 * 60 * 1000;

dateVerified = diff < oneDay;
}


return{
verified:dateVerified,
reason: dateVerified ? "Date matched" : "Date mismatch",
reportDate
};

}

app.get("/initiatives/upload", isLoggedIn, async (req,res)=>{

    const org = await Organization.findOne({ admin:req.user._id });

    if(!org){
        return res.redirect("/organization/setup");
    }

    res.render("templates/upload");

});

app.post(
"/initiatives/upload",
isLoggedIn,
upload.fields([
{name:"report",maxCount:1},
{name:"image",maxCount:1}
]),
async (req,res)=>{

try{

const pdfFile = req.files?.report?.[0];
const imageFile = req.files?.image?.[0];

if(!pdfFile || !imageFile){
return res.send("PDF and Image are required");
}

const org = await Organization.findOne({admin:req.user._id});

if(!org){
return res.redirect("/organization/setup");
}


/* ---------------- PDF TEXT EXTRACTION ---------------- */

const pdfPath = pdfFile.path;
const pdfBuffer = fs.readFileSync(pdfPath);

const text = await extractTextFromPDF(pdfBuffer);


/* ---------------- AI PREDICTION ---------------- */

const aiResult = await getSDGPrediction(text);


/* ---------------- IMAGE METADATA ---------------- */

const imageData = extractImageMetadata(imageFile.path);


/* ---------------- CREATE IMAGE LOCATION OBJECT ---------------- */

let imageLocation = null;

if(imageData?.lat && imageData?.lng){

imageLocation = {

latitude:imageData.lat,
longitude:imageData.lng,

googleMapsLink:
`https://www.google.com/maps?q=${imageData.lat},${imageData.lng}`

};

}


/* ---------------- VERIFICATION LOGIC ---------------- */

const verification = await verifyInitiative(
text,
imageData,
req.user._id
);

const dateVerified = verification.verified;
const eventDate = verification.reportDate;


/* ---------------- SAVE INITIATIVE ---------------- */

const initiative = new Initiative({

title:req.body.title,

description:req.body.description,

location:req.body.location,

organization:org._id,

pdfPath:pdfFile.path,

imagePath:imageFile.path,

predictedSDGs:aiResult.predicted_sdgs,

confidenceScore:aiResult.confidence,

imageDate:imageData.date,

imageLatitude:imageData.lat,

imageLongitude:imageData.lng,

eventDate:eventDate,

verificationStatus: dateVerified ? "verified" : "rejected"

});

try{

await initiative.save();

}catch(err){

if(err.code === 11000){

req.flash("error","You already submitted a report for this date.");

return res.redirect("/initiatives/upload");

}

throw err;

}


/* ---------------- RESULT PAGE ---------------- */

res.render("templates/predictionResult",{

prediction:{
predicted_sdgs: aiResult.predicted_sdgs.map(sdg=>({

label: sdg.sdg,
score: sdg.score

}))
},

imageLocation,
dateVerified

});

}catch(err){

console.log(err);

res.status(500).send("Upload failed");

}

});

/* ---------------- Reports/CompanyListed ---------------- */

app.get("/reports", async (req,res)=>{

const organizations = await Organization.find().sort({ name:1 });

res.render("templates/companyList",{organizations});

});

app.get("/reports/:orgId", async (req,res)=>{

const org = await Organization.findById(req.params.orgId);

const reports = await Initiative.find({
organization:req.params.orgId,
verificationStatus:"verified"
}).sort({ eventDate:-1 });

res.render("templates/companyReports",{
org,
reports
});

});

app.post("/reports/:id/complaint", isLoggedIn, async(req,res)=>{

const reportId = req.params.id;

const report = await Initiative.findById(reportId);

if(!report){
req.flash("error","Report not found");
return res.redirect("/reports");
}


// ❌ Check if user already complained

if(report.complaintUsers.includes(req.user._id)){

req.flash("error","You have already reported this initiative");

return res.redirect(req.get("referer"));

}


// ✅ Save complaint

report.complaints += 1;

report.complaintUsers.push(req.user._id);


// ⚠️ Auto flag after 3 complaints

if(report.complaints >= 3){
report.verificationStatus = "under_review";
}

await report.save();


req.flash("success","Complaint submitted successfully");

res.redirect(req.get("referer"));

});


/* ---------------- LeaderBoard ---------------- */

app.get("/leaderboard", async (req,res)=>{

const leaderboard = await Initiative.aggregate([

{
$match:{
verificationStatus:"verified"
}
},

{
$unwind:"$confidenceScore"
},

{
$group:{
_id:"$organization",
totalScore:{ $sum:"$confidenceScore" },
reports:{ $sum:1 }
}
},

{
$lookup:{
from:"organizations",
localField:"_id",
foreignField:"_id",
as:"organization"
}
},

{
$unwind:"$organization"
},

{
$project:{
name:"$organization.name",
state:"$organization.state",
totalScore:1,
reports:1
}
},

{
$sort:{ totalScore:-1 }
}

]);

res.render("templates/leaderboard",{leaderboard});

});

/* ---------------- Server ---------------- */

app.listen(port, ()=>{
    console.log(`Server running at http://localhost:${port}`);
});