"""Sparse, relative stereo study of the shelf in DSC_1916 and DSC_1923.

Only measured image coordinates are needed. No photos or metadata are exported.
"""
import cv2
import numpy as np
from scipy.optimize import least_squares

# (x, y) of the same detail in each frame, rounded at 1100 px image width.
# The first 36 ties are on rock. The last nine are approximate vehicle
# landmarks, including the two wheels, rear contact and roof at that axle.
TIES = np.array([
    [301,118,7,41], [318,126,27,58], [324,128,35,61], [331,137,47,76],
    [353,155,72,104], [374,141,106,93], [377,78,118,17],
    [403,418,29,442], [401,368,31,378], [413,413,47,435], [417,366,58,377],
    [438,427,73,453], [430,354,80,363], [436,360,88,370], [432,315,93,315],
    [460,357,131,368], [474,396,144,416], [472,374,147,389],
    [408,131,289,102], [424,101,331,72], [451,141,356,126], [411,62,328,25],
    [432,156,327,137], [472,194,408,190], [490,216,455,220],
    [551,352,336,369], [579,362,385,382], [520,95,621,106], [534,69,666,87],
    [563,236,560,254], [578,299,492,318], [612,251,624,276], [615,263,624,288],
    [585,110,847,148], [648,150,915,198], [670,124,984,183],
    [494,537,493,573], [560,556,739,582], [562,600,740,624], [561,391,740,417],
    [606,395,798,417], [488,472,464,502], [609,487,823,507], [523,445,624,467],
    [553,477,669,504],
], dtype=float)
FOCAL = np.array([36., 34.])*1100/36
GROUPS = [(range(7), range(7, 18)), (range(18, 23), [25, 26]), ([27, 28], [29, 31, 32])]


def solve(ties, focal, initial):
    left, right = (ties.reshape(-1, 2, 2)-[550, 366.67]).transpose(1, 0, 2)/focal[:, None, None]

    def triangulate(p):
        r = cv2.Rodrigues(p[:3])[0]
        t = np.array([1., p[3], p[4]])  # fix the arbitrary baseline scale
        h = cv2.triangulatePoints(np.eye(3, 4), np.column_stack([r, t]), left.T, right.T)
        a = (h[:3]/h[3]).T
        b = a @ r.T+t
        err = np.column_stack([(a[:, :2]/a[:, 2:]-left)*focal[0],
                               (b[:, :2]/b[:, 2:]-right)*focal[1]])
        return a, err

    fit = least_squares(lambda p: triangulate(p)[1].ravel(), initial, loss='cauchy', f_scale=1.6)
    xyz, error = triangulate(fit.x)
    return fit.x, xyz, np.linalg.norm(error, axis=1)


def profiles(xyz):
    up = xyz[39]-xyz[38]
    height = np.linalg.norm(up)
    up /= height
    patches = np.array([[xyz[list(a)].mean(0), xyz[list(b)].mean(0)] for a, b in GROUPS])
    tangent = patches[0, 0]-patches[2, 0]
    tangent -= up*(up @ tangent)
    tangent /= np.linalg.norm(tangent)
    delta = (patches[:, 1]-patches[:, 0])/height
    drop = -delta @ up
    depth = delta @ np.cross(tangent, up)
    return np.column_stack([delta @ tangent, drop, depth, np.rad2deg(np.arctan2(depth, drop))])


def angles(segments):
    x, y, u, v = np.array(segments).T
    return np.rad2deg(np.arctan2(v-y, u-x))


if __name__ == '__main__':
    pose, xyz, err = solve(TIES, FOCAL, [-.021, -.789, .026, .005, .313])
    print('Median joint reprojection norm (px), rock and vehicle', np.median(err[:36]), np.median(err[36:]))
    print('Along wall, drop, recess in vehicle heights and lean from vertical in degrees')
    print(profiles(xyz).round(2))
    rng = np.random.default_rng(1916)
    trials = []
    for _ in range(120):
        jitter = rng.normal(size=TIES.shape)*np.where(np.arange(len(TIES))[:, None] < 36, .75, 3.)
        focal = FOCAL*rng.uniform(.98, 1.02, size=2)
        trials.append(profiles(solve(TIES+jitter, focal, pose)[1]))
    print('Sensitivity, 5th and 95th percentiles')
    print(np.percentile(trials, [5, 95], axis=0).round(2))
    beds = angles([[340,14,790,104], [394,114,812,214], [0,192,540,329],
                   [173,235,670,364], [202,438,421,486]])
    joints = angles([[110,145,120,22], [350,109,369,22], [180,166,207,235],
                     [612,354,640,302], [738,328,704,367], [966,398,944,439]])
    print('Projected bed angles to horizontal in DSC_1923', beds.round(1))
    print('Projected breaks relative to median bedding', abs((joints-np.median(beds)+90) % 180-90).round(1))
