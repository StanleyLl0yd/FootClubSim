"""Exact owner-requested M2 character art; not a general asset exemption."""
from pathlib import PurePosixPath

SOURCE_ARTWORK = {
    "docs/artwork/coaches/former-player.png": "704354d428670330a33e63ef72baa648e7e8c73a391f1d4f3a52c8c8a641d56d",
    "docs/artwork/coaches/theorist.png": "76715ea122aecd0f6c08937e2d0a8eaa3e6d1434d9fb34bb2224bc24077de581",
    "docs/artwork/coaches/custom.png": "c1ae9eef6d11e7227029fd32ccdf2f263022f7d8b761ba87443f2c795a312f2c",
    "src/app/artwork/coaches/former-player.webp": "f9dbd69bee991a2d76671afeb6dfd6f6a96548fbb92cb363aed0a2e15b5c393f",
    "src/app/artwork/coaches/theorist.webp": "4e591443606d9e411efcb6f56713efa1b4755598ff7299607d498383f5350a77",
    "src/app/artwork/coaches/custom.webp": "8019d311926ecf4ef7034833b3e91ba575b37b74e3c919d463b85146812a1a77",
}
WEB_ARTWORK = {
    PurePosixPath(path).stem: digest
    for path, digest in SOURCE_ARTWORK.items() if path.endswith(".webp")
}
