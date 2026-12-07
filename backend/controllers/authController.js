import {
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
  signAuthToken,
} from '../config/cookieConfig.js';
import cloudinaryDefault from '../config/cloudinaryConfig.js';
import User, { USER_ROLES, normalizeUserRole } from '../models/User.js';

function sanitizeUser(user) {
  return {
    id: user._id,
    fullName: user.fullName,
    email: user.email,
    role: normalizeUserRole(user.role),
    isActive: user.isActive !== false,
    profileImage: user.profileImage || { secure_url: '', public_id: '' },
    createdAt: user.createdAt,
  };
}

function uploadBufferToCloudinary(cloudinaryClient, buffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinaryClient.uploader.upload_stream(
      {
        folder: 'pulseworks-ai/avatars',
        resource_type: 'image',
      },
      (error, result) => {
        if (error) return reject(error);
        return resolve(result);
      }
    );
    stream.end(buffer);
  });
}

export async function register(req, res, next) {
  try {
    const { fullName, email, password, role = 'Employee' } = req.body ?? {};
    if (!fullName || !email || !password) {
      res.status(400);
      return next(new Error('Full name, email, and password are required.'));
    }

    const requestedRole = role ? normalizeUserRole(role) : 'Employee';
    if (!USER_ROLES.includes(requestedRole)) {
      res.status(400);
      return next(new Error('Role must be Admin, Manager, or Employee.'));
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      res.status(409);
      return next(new Error('An account with this email already exists.'));
    }

    const user = await User.create({
      fullName: String(fullName).trim(),
      email: normalizedEmail,
      password,
      role: requestedRole,
    });

    res.cookie(AUTH_COOKIE_NAME, signAuthToken(user), getAuthCookieOptions());

    return res.status(201).json({
      message: 'Registration successful.',
      user: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password, role } = req.body ?? {};
    if (!email || !password) {
      res.status(400);
      return next(new Error('Email and password are required.'));
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+password');
    if (!user || !(await user.matchPassword(password))) {
      res.status(401);
      return next(new Error('Invalid email or password.'));
    }

    if (user.isActive === false) {
      res.status(403);
      return next(new Error('Account is deactivated. Contact an administrator.'));
    }

    user.role = normalizeUserRole(user.role);

    if (role !== undefined && String(role).trim() !== '') {
      const requestedRole = normalizeUserRole(role);
      if (!USER_ROLES.includes(requestedRole)) {
        res.status(400);
        return next(new Error('Role must be Admin, Manager, or Employee.'));
      }
      if (requestedRole !== user.role) {
        res.status(403);
        return next(
          new Error(`Role mismatch: this account is registered as ${user.role}.`)
        );
      }
    }

    res.cookie(AUTH_COOKIE_NAME, signAuthToken(user), getAuthCookieOptions());

    return res.status(200).json({
      message: 'Login successful.',
      user: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

export async function logout(_req, res) {
  res.clearCookie(AUTH_COOKIE_NAME, getAuthCookieOptions({ clear: true }));
  return res.status(200).json({ message: 'Logged out successfully.' });
}

export async function getMe(req, res) {
  return res.status(200).json({ user: sanitizeUser(req.user) });
}

export async function updateProfile(req, res, next) {
  try {
    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      res.status(404);
      return next(new Error('User not found.'));
    }

    if (req.body?.fullName) {
      user.fullName = String(req.body.fullName).trim();
    }

    if (req.body?.password) {
      if (String(req.body.password).length < 6) {
        res.status(400);
        return next(new Error('Password must be at least 6 characters.'));
      }
      user.password = req.body.password;
    }

    const updated = await user.save();
    return res.status(200).json({ user: sanitizeUser(updated) });
  } catch (err) {
    return next(err);
  }
}

export async function uploadProfileImage(req, res, next) {
  if (!req.file || !req.file.buffer) {
    res.status(400);
    return next(new Error('An image file (JPG, JPEG, PNG, or WEBP) is required.'));
  }

  const cloudinaryClient = req.app.locals.cloudinary || cloudinaryDefault;

  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      res.status(404);
      return next(new Error('User not found.'));
    }

    const previousPublicId = user.profileImage?.public_id;
    const uploadResult = await uploadBufferToCloudinary(
      cloudinaryClient,
      req.file.buffer
    );

    user.profileImage = {
      secure_url: uploadResult.secure_url,
      public_id: uploadResult.public_id,
    };

    const updated = await user.save();

    if (previousPublicId && previousPublicId !== uploadResult.public_id) {
      await cloudinaryClient.uploader.destroy(previousPublicId).catch(() => {});
    }

    return res.status(200).json({
      message: 'Profile image uploaded successfully.',
      profileImage: updated.profileImage,
      user: sanitizeUser(updated),
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteProfileImage(req, res, next) {
  const cloudinaryClient = req.app.locals.cloudinary || cloudinaryDefault;

  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      res.status(404);
      return next(new Error('User not found.'));
    }

    const publicId = user.profileImage?.public_id;
    if (publicId) {
      await cloudinaryClient.uploader.destroy(publicId).catch(() => {});
    }

    user.profileImage = { secure_url: '', public_id: '' };
    const updated = await user.save();

    return res.status(200).json({
      message: 'Profile image deleted successfully.',
      user: sanitizeUser(updated),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getUsers(_req, res, next) {
  try {
    const users = await User.find({})
      .select('fullName email role profileImage createdAt')
      .sort({ createdAt: 1 });
    return res.status(200).json(users.map(sanitizeUser));
  } catch (err) {
    return next(err);
  }
}
