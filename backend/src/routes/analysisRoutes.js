'use strict';

const { Router } = require('express');
const { getAnalysisByUploadId } = require('../controllers/analysisController');

const router = Router();

router.get('/:uploadId', getAnalysisByUploadId);

module.exports = router;
