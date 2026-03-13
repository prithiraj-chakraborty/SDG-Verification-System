const mongoose = require("mongoose");
const passportLocalMongoose = require("passport-local-mongoose");

const UserSchema = new mongoose.Schema({

    email:{
        type:String,
        required:true
    },

    role:{
        type:String,
        enum:["govAdmin","orgAdmin","publicUser"],
        default:"publicUser"
    },

    organization:{
        type:String,
        default:null
    }

});

UserSchema.plugin(passportLocalMongoose.default || passportLocalMongoose);

module.exports = mongoose.model("User",UserSchema);