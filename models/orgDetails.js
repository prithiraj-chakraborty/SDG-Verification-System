const mongoose = require("mongoose");

const organizationSchema = new mongoose.Schema({

    name:{
        type:String,
        required:true
    },

    type:{
        type:String,
        required:true
    },

    state:{
        type:String,
        required:true
    },

    district:{
        type:String,
        required:true
    },

    address:{
        type:String,
        required:true
    },

    contact:{
        type:String,
        required:true,
        match:[/^[0-9]{10}$/, "Mobile number must be 10 digits"]
    },

    website:String,

    sdgFocus:{
        type:String,
        required:true
    },

    description:{
        type:String,
        required:true
    },

    admin:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User"
    }

});

module.exports = mongoose.model("Organization", organizationSchema);