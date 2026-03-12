var express = require('express');
var router = express.Router();
let userController = require('../controllers/users');
let userModel = require('../schemas/users');
let bcrypt = require('bcrypt');
let jwt = require('jsonwebtoken');
let { checkLogin } = require('../utils/authHandler');
let crypto = require('crypto');

router.post('/register', async function (req, res, next) {
  let newUser = await userController.CreateAnUser(
    req.body.username,
    req.body.password,
    req.body.email,
    '69a4f929f8d941f2dd234b88'
  );
  res.send(newUser);
});

router.post('/login', async function (req, res, next) {
  let { username, password } = req.body;
  let getUser = await userController.FindByUsername(username);
  if (!getUser) {
    res.status(404).send({ message: "username khong ton tai hoac thong tin dang nhap sai" });
    return;
  }
  let result = bcrypt.compareSync(password, getUser.password);
  if (result) {
    let token = jwt.sign({
      id: getUser._id,
      exp: Date.now() + 3600 * 1000
    }, "HUTECH");
    res.cookie("token", token, { httpOnly: true, maxAge: 60 * 60 * 1000 });
    res.send(token);
  } else {
    res.status(404).send({ message: "username khong ton tai hoac thong tin dang nhap sai" });
  }
});

router.get('/me', checkLogin, async function (req, res, next) {
  let user = await userController.FindByID(req.userId);
  res.send(user);
});

router.post('/logout', checkLogin, function (req, res, next) {
  res.cookie('token', null, { maxAge: 0, httpOnly: true });
  res.send("logout");
});

// FIX: đổi mật khẩu với oldPassword và newPassword
router.post('/changepassword', checkLogin, async function (req, res, next) {
  try {
    let { oldPassword, newPassword } = req.body;

    if (!oldPassword || !newPassword) {
      return res.status(400).send({ message: "Vui long nhap oldPassword va newPassword" });
    }

    // Lấy user kèm password (FindByID dùng populate nhưng không select password, dùng findById trực tiếp)
    let user = await userModel.findById(req.userId);
    if (!user) return res.status(404).send({ message: "User not found" });

    // Kiểm tra oldPassword
    let isMatch = bcrypt.compareSync(oldPassword, user.password);
    if (!isMatch) {
      return res.status(400).send({ message: "Mat khau cu khong dung" });
    }

    // Hash newPassword thủ công (tránh pre-save hash lại 2 lần)
    let salt = bcrypt.genSaltSync(10);
    user.password = bcrypt.hashSync(newPassword, salt);

    // Dùng updateOne để bypass pre-save hook (tránh hash lại)
    await userModel.updateOne({ _id: user._id }, { password: user.password });

    res.send({ message: "Da cap nhat password thanh cong" });
  } catch (err) {
    res.status(500).send({ message: err.message });
  }
});

router.post('/forgotpassword', async function (req, res, next) {
  let email = req.body.email;
  let user = await userController.FindByEmail(email);
  if (user) {
    user.forgotPasswordToken = crypto.randomBytes(31).toString('hex');
    user.forgotPasswordTokenExp = new Date(Date.now() + 10 * 60 * 1000);
    await user.save();
    res.send("gui mail reset pass");
    return;
  }
  res.send("email khong ton tai");
});

router.post('/resetpassword/:token', async function (req, res, next) {
  let token = req.params.token;
  let newPassword = req.body.password;
  let getUser = await userController.FindByToken(token);
  if (getUser) {
    let salt = bcrypt.genSaltSync(10);
    getUser.password = bcrypt.hashSync(newPassword, salt);
    await userModel.updateOne({ _id: getUser._id }, {
      password: getUser.password,
      forgotPasswordToken: '',
      forgotPasswordTokenExp: null
    });
    res.send("da cap nhat");
  } else {
    res.send("loi token");
  }
});

module.exports = router;