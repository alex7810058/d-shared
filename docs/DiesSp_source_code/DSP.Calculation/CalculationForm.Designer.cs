using System;

namespace DSP.Calculation
{
    partial class CalculationForm
    {
        /// <summary>
        /// Required designer variable.
        /// </summary>
        private System.ComponentModel.IContainer components = null;

        #region Windows Form Designer generated code

        /// <summary>
        /// Required method for Designer support - do not modify
        /// the contents of this method with the code editor.
        /// </summary>
        private void InitializeComponent()
        {
      this.components = new System.ComponentModel.Container();
      System.Windows.Forms.Label labelLengthCaption;
      System.Windows.Forms.Panel panelLogger;
      System.Windows.Forms.Panel panelAcsSeriesPadding;
      System.ComponentModel.ComponentResourceManager resources = new System.ComponentModel.ComponentResourceManager(typeof(CalculationForm));
      System.Windows.Forms.Panel panelParameters;
      System.Windows.Forms.SplitContainer splitParameters;
      System.Windows.Forms.Label labelNumAvgCaption;
      this.tbLogger = new System.Windows.Forms.TextBox();
      this.lvAcsSeries = new System.Windows.Forms.ListView();
      this.colAcsSeries = ((System.Windows.Forms.ColumnHeader)(new System.Windows.Forms.ColumnHeader()));
      this.imgMain = new System.Windows.Forms.ImageList(this.components);
      this.panelScalar = new System.Windows.Forms.Panel();
      this.labelUnit = new System.Windows.Forms.Label();
      this.labelNumAvg = new System.Windows.Forms.Label();
      this.labelDate = new System.Windows.Forms.Label();
      this.labelLength = new System.Windows.Forms.Label();
      this.labelExpValueCaption = new System.Windows.Forms.Label();
      this.labelExpectedValue = new System.Windows.Forms.Label();
      this.labelExcess = new System.Windows.Forms.Label();
      this.labelPeakFactorCaption = new System.Windows.Forms.Label();
      this.labelPeakFactor = new System.Windows.Forms.Label();
      this.labelRms = new System.Windows.Forms.Label();
      this.labelRmsCaption = new System.Windows.Forms.Label();
      this.labelExcessCaption = new System.Windows.Forms.Label();
      this.chartSignal = new Steema.TeeChart.TChart();
      this.cursorSignal = new Steema.TeeChart.Tools.CursorTool();
      this.btParameters = new System.Windows.Forms.Button();
      this.tbComment = new System.Windows.Forms.TextBox();
      this.imgVisualizers = new System.Windows.Forms.ImageList(this.components);
      this.scMain = new System.Windows.Forms.SplitContainer();
      this.panelViews = new System.Windows.Forms.Panel();
      this.scAcsSeries = new System.Windows.Forms.SplitContainer();
      this.panelAcsSeries = new System.Windows.Forms.Panel();
      this.panelAcsSeriesTitle = new System.Windows.Forms.Panel();
      this.btTxtExport = new System.Windows.Forms.Button();
      this.imgButtons = new System.Windows.Forms.ImageList(this.components);
      this.labelAcsSeriesTitle = new System.Windows.Forms.Label();
      this.chbCheckedAll = new System.Windows.Forms.CheckBox();
      this.btAcsSeriesInfo = new System.Windows.Forms.Button();
      this.btRemoveAcsSeries = new System.Windows.Forms.Button();
      this.scVisualizers = new System.Windows.Forms.SplitContainer();
      this.panelVisualizers = new System.Windows.Forms.Panel();
      this.panelVisualizersPadding = new System.Windows.Forms.Panel();
      this.lvVisualizers = new System.Windows.Forms.ListView();
      this.panelVisualizersTitle = new System.Windows.Forms.Panel();
      this.btCloseAllVisualizers = new System.Windows.Forms.Button();
      this.btOpenFromAcsTypes = new System.Windows.Forms.Button();
      this.labelVisualizers = new System.Windows.Forms.Label();
      this.scDsp = new System.Windows.Forms.SplitContainer();
      this.panelDsp = new System.Windows.Forms.Panel();
      this.lvDsp = new System.Windows.Forms.ListView();
      this.imgProcessors = new System.Windows.Forms.ImageList(this.components);
      this.panelDspTitle = new System.Windows.Forms.Panel();
      this.btStartDsp = new System.Windows.Forms.Button();
      this.labelDsp = new System.Windows.Forms.Label();
      this.btConfigDspList = new System.Windows.Forms.Button();
      this.panelActions = new System.Windows.Forms.Panel();
      this.lvActions = new System.Windows.Forms.ListView();
      this.imgActions = new System.Windows.Forms.ImageList(this.components);
      this.panelActionsTitle = new System.Windows.Forms.Panel();
      this.btProcSettings = new System.Windows.Forms.Button();
      this.btCancelActions = new System.Windows.Forms.Button();
      this.labelActions = new System.Windows.Forms.Label();
      this.toolTip = new System.Windows.Forms.ToolTip(this.components);
      labelLengthCaption = new System.Windows.Forms.Label();
      panelLogger = new System.Windows.Forms.Panel();
      panelAcsSeriesPadding = new System.Windows.Forms.Panel();
      panelParameters = new System.Windows.Forms.Panel();
      splitParameters = new System.Windows.Forms.SplitContainer();
      labelNumAvgCaption = new System.Windows.Forms.Label();
      panelLogger.SuspendLayout();
      panelAcsSeriesPadding.SuspendLayout();
      panelParameters.SuspendLayout();
      this.panelScalar.SuspendLayout();
      ((System.ComponentModel.ISupportInitialize)(splitParameters)).BeginInit();
      splitParameters.Panel1.SuspendLayout();
      splitParameters.Panel2.SuspendLayout();
      splitParameters.SuspendLayout();
      ((System.ComponentModel.ISupportInitialize)(this.scMain)).BeginInit();
      this.scMain.Panel1.SuspendLayout();
      this.scMain.Panel2.SuspendLayout();
      this.scMain.SuspendLayout();
      ((System.ComponentModel.ISupportInitialize)(this.scAcsSeries)).BeginInit();
      this.scAcsSeries.Panel1.SuspendLayout();
      this.scAcsSeries.Panel2.SuspendLayout();
      this.scAcsSeries.SuspendLayout();
      this.panelAcsSeries.SuspendLayout();
      this.panelAcsSeriesTitle.SuspendLayout();
      ((System.ComponentModel.ISupportInitialize)(this.scVisualizers)).BeginInit();
      this.scVisualizers.Panel1.SuspendLayout();
      this.scVisualizers.Panel2.SuspendLayout();
      this.scVisualizers.SuspendLayout();
      this.panelVisualizers.SuspendLayout();
      this.panelVisualizersPadding.SuspendLayout();
      this.panelVisualizersTitle.SuspendLayout();
      ((System.ComponentModel.ISupportInitialize)(this.scDsp)).BeginInit();
      this.scDsp.Panel1.SuspendLayout();
      this.scDsp.Panel2.SuspendLayout();
      this.scDsp.SuspendLayout();
      this.panelDsp.SuspendLayout();
      this.panelDspTitle.SuspendLayout();
      this.panelActions.SuspendLayout();
      this.panelActionsTitle.SuspendLayout();
      this.SuspendLayout();
      // 
      // labelLengthCaption
      // 
      labelLengthCaption.AutoSize = true;
      labelLengthCaption.Location = new System.Drawing.Point(3, 33);
      labelLengthCaption.Name = "labelLengthCaption";
      labelLengthCaption.Size = new System.Drawing.Size(43, 13);
      labelLengthCaption.TabIndex = 2;
      labelLengthCaption.Text = "Длина:";
      // 
      // panelLogger
      // 
      panelLogger.Controls.Add(this.tbLogger);
      panelLogger.Dock = System.Windows.Forms.DockStyle.Bottom;
      panelLogger.Location = new System.Drawing.Point(0, 656);
      panelLogger.Margin = new System.Windows.Forms.Padding(0);
      panelLogger.Name = "panelLogger";
      panelLogger.Padding = new System.Windows.Forms.Padding(3);
      panelLogger.Size = new System.Drawing.Size(645, 26);
      panelLogger.TabIndex = 1;
      // 
      // tbLogger
      // 
      this.tbLogger.Dock = System.Windows.Forms.DockStyle.Fill;
      this.tbLogger.Font = new System.Drawing.Font("Microsoft Sans Serif", 8.25F, System.Drawing.FontStyle.Bold, System.Drawing.GraphicsUnit.Point, ((byte)(204)));
      this.tbLogger.Location = new System.Drawing.Point(3, 3);
      this.tbLogger.Margin = new System.Windows.Forms.Padding(0);
      this.tbLogger.Name = "tbLogger";
      this.tbLogger.ReadOnly = true;
      this.tbLogger.Size = new System.Drawing.Size(639, 20);
      this.tbLogger.TabIndex = 0;
      this.tbLogger.KeyDown += new System.Windows.Forms.KeyEventHandler(this.tbLogger_KeyDown);
      // 
      // panelAcsSeriesPadding
      // 
      panelAcsSeriesPadding.BackColor = System.Drawing.SystemColors.Info;
      panelAcsSeriesPadding.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      panelAcsSeriesPadding.Controls.Add(this.lvAcsSeries);
      panelAcsSeriesPadding.Dock = System.Windows.Forms.DockStyle.Fill;
      panelAcsSeriesPadding.Location = new System.Drawing.Point(0, 25);
      panelAcsSeriesPadding.Name = "panelAcsSeriesPadding";
      panelAcsSeriesPadding.Padding = new System.Windows.Forms.Padding(5, 0, 0, 0);
      panelAcsSeriesPadding.Size = new System.Drawing.Size(295, 183);
      panelAcsSeriesPadding.TabIndex = 0;
      // 
      // lvAcsSeries
      // 
      this.lvAcsSeries.BackColor = System.Drawing.SystemColors.Info;
      this.lvAcsSeries.BorderStyle = System.Windows.Forms.BorderStyle.None;
      this.lvAcsSeries.CheckBoxes = true;
      this.lvAcsSeries.Columns.AddRange(new System.Windows.Forms.ColumnHeader[] {
            this.colAcsSeries});
      this.lvAcsSeries.Dock = System.Windows.Forms.DockStyle.Fill;
      this.lvAcsSeries.Location = new System.Drawing.Point(5, 0);
      this.lvAcsSeries.Name = "lvAcsSeries";
      this.lvAcsSeries.ShowItemToolTips = true;
      this.lvAcsSeries.Size = new System.Drawing.Size(288, 181);
      this.lvAcsSeries.SmallImageList = this.imgMain;
      this.lvAcsSeries.TabIndex = 0;
      this.lvAcsSeries.UseCompatibleStateImageBehavior = false;
      this.lvAcsSeries.View = System.Windows.Forms.View.List;
      this.lvAcsSeries.ItemChecked += new System.Windows.Forms.ItemCheckedEventHandler(this.lvAcsSeries_ItemChecked);
      this.lvAcsSeries.KeyDown += new System.Windows.Forms.KeyEventHandler(this.lvAcsSeries_KeyDown);
      // 
      // colAcsSeries
      // 
      this.colAcsSeries.Width = -1;
      // 
      // imgMain
      // 
      this.imgMain.ImageStream = ((System.Windows.Forms.ImageListStreamer)(resources.GetObject("imgMain.ImageStream")));
      this.imgMain.TransparentColor = System.Drawing.Color.Transparent;
      this.imgMain.Images.SetKeyName(0, "2rightarrow.png");
      // 
      // panelParameters
      // 
      panelParameters.BackColor = System.Drawing.SystemColors.Info;
      panelParameters.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      panelParameters.Controls.Add(this.panelScalar);
      panelParameters.Controls.Add(this.chartSignal);
      panelParameters.Controls.Add(this.btParameters);
      panelParameters.Dock = System.Windows.Forms.DockStyle.Bottom;
      panelParameters.Location = new System.Drawing.Point(0, 228);
      panelParameters.Name = "panelParameters";
      panelParameters.Size = new System.Drawing.Size(295, 69);
      panelParameters.TabIndex = 3;
      // 
      // panelScalar
      // 
      this.panelScalar.Controls.Add(splitParameters);
      this.panelScalar.Dock = System.Windows.Forms.DockStyle.Fill;
      this.panelScalar.Location = new System.Drawing.Point(0, 0);
      this.panelScalar.Name = "panelScalar";
      this.panelScalar.Size = new System.Drawing.Size(271, 67);
      this.panelScalar.TabIndex = 1;
      // 
      // splitParameters
      // 
      splitParameters.Dock = System.Windows.Forms.DockStyle.Fill;
      splitParameters.IsSplitterFixed = true;
      splitParameters.Location = new System.Drawing.Point(0, 0);
      splitParameters.Name = "splitParameters";
      // 
      // splitParameters.Panel1
      // 
      splitParameters.Panel1.Controls.Add(this.labelUnit);
      splitParameters.Panel1.Controls.Add(this.labelNumAvg);
      splitParameters.Panel1.Controls.Add(this.labelDate);
      splitParameters.Panel1.Controls.Add(labelLengthCaption);
      splitParameters.Panel1.Controls.Add(labelNumAvgCaption);
      splitParameters.Panel1.Controls.Add(this.labelLength);
      // 
      // splitParameters.Panel2
      // 
      splitParameters.Panel2.Controls.Add(this.labelExpValueCaption);
      splitParameters.Panel2.Controls.Add(this.labelExpectedValue);
      splitParameters.Panel2.Controls.Add(this.labelExcess);
      splitParameters.Panel2.Controls.Add(this.labelPeakFactorCaption);
      splitParameters.Panel2.Controls.Add(this.labelPeakFactor);
      splitParameters.Panel2.Controls.Add(this.labelRms);
      splitParameters.Panel2.Controls.Add(this.labelRmsCaption);
      splitParameters.Panel2.Controls.Add(this.labelExcessCaption);
      splitParameters.Size = new System.Drawing.Size(271, 67);
      splitParameters.SplitterDistance = 131;
      splitParameters.TabIndex = 1;
      splitParameters.TabStop = false;
      // 
      // labelUnit
      // 
      this.labelUnit.AutoSize = true;
      this.labelUnit.Location = new System.Drawing.Point(3, 3);
      this.labelUnit.Name = "labelUnit";
      this.labelUnit.Size = new System.Drawing.Size(53, 13);
      this.labelUnit.TabIndex = 0;
      this.labelUnit.Text = "-Агрегат-";
      // 
      // labelNumAvg
      // 
      this.labelNumAvg.AutoSize = true;
      this.labelNumAvg.Location = new System.Drawing.Point(84, 48);
      this.labelNumAvg.Name = "labelNumAvg";
      this.labelNumAvg.Size = new System.Drawing.Size(13, 13);
      this.labelNumAvg.TabIndex = 5;
      this.labelNumAvg.Text = "0";
      // 
      // labelDate
      // 
      this.labelDate.AutoSize = true;
      this.labelDate.Location = new System.Drawing.Point(3, 18);
      this.labelDate.Name = "labelDate";
      this.labelDate.Size = new System.Drawing.Size(39, 13);
      this.labelDate.TabIndex = 1;
      this.labelDate.Text = "-Дата-";
      // 
      // labelNumAvgCaption
      // 
      labelNumAvgCaption.AutoSize = true;
      labelNumAvgCaption.Location = new System.Drawing.Point(3, 48);
      labelNumAvgCaption.Name = "labelNumAvgCaption";
      labelNumAvgCaption.Size = new System.Drawing.Size(72, 13);
      labelNumAvgCaption.TabIndex = 4;
      labelNumAvgCaption.Text = "Усреднений:";
      // 
      // labelLength
      // 
      this.labelLength.AutoSize = true;
      this.labelLength.Location = new System.Drawing.Point(84, 33);
      this.labelLength.Name = "labelLength";
      this.labelLength.Size = new System.Drawing.Size(13, 13);
      this.labelLength.TabIndex = 3;
      this.labelLength.Text = "0";
      // 
      // labelExpValueCaption
      // 
      this.labelExpValueCaption.AutoSize = true;
      this.labelExpValueCaption.Location = new System.Drawing.Point(3, 3);
      this.labelExpValueCaption.Name = "labelExpValueCaption";
      this.labelExpValueCaption.Size = new System.Drawing.Size(83, 13);
      this.labelExpValueCaption.TabIndex = 0;
      this.labelExpValueCaption.Text = "Мат.ожидание:";
      // 
      // labelExpectedValue
      // 
      this.labelExpectedValue.AutoSize = true;
      this.labelExpectedValue.Location = new System.Drawing.Point(88, 3);
      this.labelExpectedValue.Name = "labelExpectedValue";
      this.labelExpectedValue.Size = new System.Drawing.Size(28, 13);
      this.labelExpectedValue.TabIndex = 1;
      this.labelExpectedValue.Text = "0.00";
      // 
      // labelExcess
      // 
      this.labelExcess.AutoSize = true;
      this.labelExcess.Location = new System.Drawing.Point(88, 33);
      this.labelExcess.Name = "labelExcess";
      this.labelExcess.Size = new System.Drawing.Size(28, 13);
      this.labelExcess.TabIndex = 7;
      this.labelExcess.Text = "0.00";
      // 
      // labelPeakFactorCaption
      // 
      this.labelPeakFactorCaption.AutoSize = true;
      this.labelPeakFactorCaption.Location = new System.Drawing.Point(3, 48);
      this.labelPeakFactorCaption.Name = "labelPeakFactorCaption";
      this.labelPeakFactorCaption.Size = new System.Drawing.Size(70, 13);
      this.labelPeakFactorCaption.TabIndex = 4;
      this.labelPeakFactorCaption.Text = "Пик-фактор:";
      // 
      // labelPeakFactor
      // 
      this.labelPeakFactor.AutoSize = true;
      this.labelPeakFactor.Location = new System.Drawing.Point(88, 48);
      this.labelPeakFactor.Name = "labelPeakFactor";
      this.labelPeakFactor.Size = new System.Drawing.Size(28, 13);
      this.labelPeakFactor.TabIndex = 5;
      this.labelPeakFactor.Text = "0.00";
      // 
      // labelRms
      // 
      this.labelRms.AutoSize = true;
      this.labelRms.Location = new System.Drawing.Point(88, 18);
      this.labelRms.Name = "labelRms";
      this.labelRms.Size = new System.Drawing.Size(28, 13);
      this.labelRms.TabIndex = 3;
      this.labelRms.Text = "0.00";
      // 
      // labelRmsCaption
      // 
      this.labelRmsCaption.AutoSize = true;
      this.labelRmsCaption.Location = new System.Drawing.Point(3, 18);
      this.labelRmsCaption.Name = "labelRmsCaption";
      this.labelRmsCaption.Size = new System.Drawing.Size(31, 13);
      this.labelRmsCaption.TabIndex = 2;
      this.labelRmsCaption.Text = "СКЗ:";
      // 
      // labelExcessCaption
      // 
      this.labelExcessCaption.AutoSize = true;
      this.labelExcessCaption.Location = new System.Drawing.Point(3, 33);
      this.labelExcessCaption.Name = "labelExcessCaption";
      this.labelExcessCaption.Size = new System.Drawing.Size(53, 13);
      this.labelExcessCaption.TabIndex = 6;
      this.labelExcessCaption.Text = "Эксцесс:";
      // 
      // chartSignal
      // 
      // 
      // 
      // 
      this.chartSignal.Aspect.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.HighSpeed;
      this.chartSignal.Aspect.TextRenderingHint = System.Drawing.Text.TextRenderingHint.SystemDefault;
      this.chartSignal.Aspect.View3D = false;
      this.chartSignal.Aspect.ZOffset = 0D;
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.Bottom.AxisPen.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.Bottom.AxisPen.Width = 1;
      // 
      // 
      // 
      this.chartSignal.Axes.Bottom.Grid.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.Bottom.Grid.Style = System.Drawing.Drawing2D.DashStyle.Solid;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.Bottom.Labels.Font.Name = "Times New Roman";
      this.chartSignal.Axes.Bottom.Labels.Font.Size = 10;
      this.chartSignal.Axes.Bottom.Labels.Font.SizeFloat = 10F;
      this.chartSignal.Axes.Bottom.MaximumOffset = 2;
      this.chartSignal.Axes.Bottom.MinimumOffset = 2;
      // 
      // 
      // 
      this.chartSignal.Axes.Bottom.MinorTicks.Visible = false;
      // 
      // 
      // 
      this.chartSignal.Axes.Bottom.Ticks.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.Bottom.Ticks.Length = 2;
      // 
      // 
      // 
      this.chartSignal.Axes.Bottom.TicksInner.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.Bottom.Title.Font.Name = "Times New Roman";
      this.chartSignal.Axes.Bottom.Visible = false;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.Depth.AxisPen.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.Depth.AxisPen.Width = 1;
      // 
      // 
      // 
      this.chartSignal.Axes.Depth.Grid.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.Depth.Grid.Style = System.Drawing.Drawing2D.DashStyle.Solid;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.Depth.Labels.Font.Name = "Times New Roman";
      this.chartSignal.Axes.Depth.Labels.Font.Size = 10;
      this.chartSignal.Axes.Depth.Labels.Font.SizeFloat = 10F;
      // 
      // 
      // 
      this.chartSignal.Axes.Depth.MinorTicks.Visible = false;
      // 
      // 
      // 
      this.chartSignal.Axes.Depth.Ticks.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.Depth.Ticks.Length = 2;
      // 
      // 
      // 
      this.chartSignal.Axes.Depth.TicksInner.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.Depth.Title.Font.Name = "Times New Roman";
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.DepthTop.AxisPen.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.DepthTop.AxisPen.Width = 1;
      // 
      // 
      // 
      this.chartSignal.Axes.DepthTop.Grid.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.DepthTop.Grid.Style = System.Drawing.Drawing2D.DashStyle.Solid;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.DepthTop.Labels.Font.Name = "Times New Roman";
      this.chartSignal.Axes.DepthTop.Labels.Font.Size = 10;
      this.chartSignal.Axes.DepthTop.Labels.Font.SizeFloat = 10F;
      // 
      // 
      // 
      this.chartSignal.Axes.DepthTop.MinorTicks.Visible = false;
      // 
      // 
      // 
      this.chartSignal.Axes.DepthTop.Ticks.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.DepthTop.Ticks.Length = 2;
      // 
      // 
      // 
      this.chartSignal.Axes.DepthTop.TicksInner.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.DepthTop.Title.Font.Name = "Times New Roman";
      this.chartSignal.Axes.DrawBehind = false;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.Left.AxisPen.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.Left.AxisPen.Width = 1;
      // 
      // 
      // 
      this.chartSignal.Axes.Left.Grid.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.Left.Grid.Style = System.Drawing.Drawing2D.DashStyle.Solid;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.Left.Labels.Font.Name = "Times New Roman";
      this.chartSignal.Axes.Left.Labels.Font.Size = 10;
      this.chartSignal.Axes.Left.Labels.Font.SizeFloat = 10F;
      this.chartSignal.Axes.Left.Labels.ValueFormat = "#,##0.#####";
      this.chartSignal.Axes.Left.MaximumOffset = 2;
      this.chartSignal.Axes.Left.MinimumOffset = 2;
      // 
      // 
      // 
      this.chartSignal.Axes.Left.MinorTicks.Visible = false;
      // 
      // 
      // 
      this.chartSignal.Axes.Left.Ticks.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.Left.Ticks.Length = 2;
      // 
      // 
      // 
      this.chartSignal.Axes.Left.TicksInner.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.Left.Title.Font.Name = "Times New Roman";
      this.chartSignal.Axes.Left.Visible = false;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.Right.AxisPen.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.Right.AxisPen.Width = 1;
      // 
      // 
      // 
      this.chartSignal.Axes.Right.Grid.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.Right.Grid.Style = System.Drawing.Drawing2D.DashStyle.Solid;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.Right.Labels.Font.Name = "Times New Roman";
      this.chartSignal.Axes.Right.Labels.Font.Size = 10;
      this.chartSignal.Axes.Right.Labels.Font.SizeFloat = 10F;
      // 
      // 
      // 
      this.chartSignal.Axes.Right.MinorTicks.Visible = false;
      // 
      // 
      // 
      this.chartSignal.Axes.Right.Ticks.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.Right.Ticks.Length = 2;
      // 
      // 
      // 
      this.chartSignal.Axes.Right.TicksInner.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.Right.Title.Font.Name = "Times New Roman";
      this.chartSignal.Axes.Right.Visible = false;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.Top.AxisPen.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.Top.AxisPen.Width = 1;
      // 
      // 
      // 
      this.chartSignal.Axes.Top.Grid.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.Top.Grid.Style = System.Drawing.Drawing2D.DashStyle.Solid;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.Top.Labels.Font.Name = "Times New Roman";
      this.chartSignal.Axes.Top.Labels.Font.Size = 10;
      this.chartSignal.Axes.Top.Labels.Font.SizeFloat = 10F;
      // 
      // 
      // 
      this.chartSignal.Axes.Top.MinorTicks.Visible = false;
      // 
      // 
      // 
      this.chartSignal.Axes.Top.Ticks.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Axes.Top.Ticks.Length = 2;
      // 
      // 
      // 
      this.chartSignal.Axes.Top.TicksInner.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Axes.Top.Title.Font.Name = "Times New Roman";
      this.chartSignal.Axes.Top.Visible = false;
      this.chartSignal.Axes.Visible = false;
      this.chartSignal.BackColor = System.Drawing.SystemColors.Info;
      this.chartSignal.Cursor = System.Windows.Forms.Cursors.Default;
      this.chartSignal.Dock = System.Windows.Forms.DockStyle.Fill;
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Header.Brush.Gradient.EndColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(0)))));
      this.chartSignal.Header.Brush.Gradient.MiddleColor = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Header.Brush.Gradient.SigmaFocus = 0F;
      this.chartSignal.Header.Brush.Gradient.SigmaScale = 0F;
      this.chartSignal.Header.Brush.Gradient.StartColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Header.Font.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Header.Font.Name = "Times New Roman";
      this.chartSignal.Header.Font.Size = 12;
      this.chartSignal.Header.Font.SizeFloat = 12F;
      this.chartSignal.Header.Lines = new string[] {
        ""};
      // 
      // 
      // 
      this.chartSignal.Header.Pen.Visible = false;
      this.chartSignal.Header.Visible = false;
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Legend.Brush.Gradient.EndColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(0)))));
      this.chartSignal.Legend.Brush.Gradient.MiddleColor = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Legend.Brush.Gradient.SigmaFocus = 0F;
      this.chartSignal.Legend.Brush.Gradient.SigmaScale = 0F;
      this.chartSignal.Legend.Brush.Gradient.StartColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      // 
      // 
      // 
      this.chartSignal.Legend.Font.Name = "Times New Roman";
      this.chartSignal.Legend.Font.Size = 10;
      this.chartSignal.Legend.Font.SizeFloat = 10F;
      this.chartSignal.Legend.LegendStyle = Steema.TeeChart.LegendStyles.Series;
      // 
      // 
      // 
      this.chartSignal.Legend.Pen.Visible = false;
      // 
      // 
      // 
      this.chartSignal.Legend.Symbol.DefaultPen = false;
      // 
      // 
      // 
      this.chartSignal.Legend.Symbol.Pen.Visible = false;
      this.chartSignal.Legend.Transparent = true;
      this.chartSignal.Legend.Visible = false;
      this.chartSignal.Location = new System.Drawing.Point(0, 0);
      this.chartSignal.Name = "chartSignal";
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Panel.Bevel.Outer = Steema.TeeChart.Drawing.BevelStyles.None;
      // 
      // 
      // 
      this.chartSignal.Panel.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      // 
      // 
      // 
      this.chartSignal.Panel.Brush.Gradient.EndColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(0)))));
      this.chartSignal.Panel.Brush.Gradient.MiddleColor = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Panel.Brush.Gradient.SigmaFocus = 0F;
      this.chartSignal.Panel.Brush.Gradient.SigmaScale = 0F;
      this.chartSignal.Panel.Brush.Gradient.StartColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      this.chartSignal.Panel.Brush.Gradient.UseMiddle = false;
      this.chartSignal.Panel.Brush.Gradient.Visible = false;
      this.chartSignal.Panel.Brush.Visible = false;
      this.chartSignal.Panel.MarginBottom = 0D;
      this.chartSignal.Panel.MarginLeft = 0D;
      this.chartSignal.Panel.MarginRight = 0D;
      this.chartSignal.Panel.MarginTop = 0D;
      this.chartSignal.Panel.MarginUnits = Steema.TeeChart.PanelMarginUnits.Pixels;
      // 
      // 
      // 
      this.chartSignal.Panel.Pen.Width = 0;
      this.chartSignal.Size = new System.Drawing.Size(271, 67);
      this.chartSignal.TabIndex = 2;
      this.chartSignal.TabStop = false;
      this.chartSignal.Tools.Add(this.cursorSignal);
      this.chartSignal.Visible = false;
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Walls.Back.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      // 
      // 
      // 
      this.chartSignal.Walls.Back.Brush.Gradient.EndColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(0)))));
      this.chartSignal.Walls.Back.Brush.Gradient.MiddleColor = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Walls.Back.Brush.Gradient.SigmaFocus = 0F;
      this.chartSignal.Walls.Back.Brush.Gradient.SigmaScale = 0F;
      this.chartSignal.Walls.Back.Brush.Gradient.StartColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      this.chartSignal.Walls.Back.Brush.Gradient.Visible = false;
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Walls.Bottom.Brush.Gradient.EndColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(0)))));
      this.chartSignal.Walls.Bottom.Brush.Gradient.MiddleColor = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Walls.Bottom.Brush.Gradient.SigmaFocus = 0F;
      this.chartSignal.Walls.Bottom.Brush.Gradient.SigmaScale = 0F;
      this.chartSignal.Walls.Bottom.Brush.Gradient.StartColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      this.chartSignal.Walls.Bottom.Visible = false;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Walls.Left.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      // 
      // 
      // 
      this.chartSignal.Walls.Left.Brush.Gradient.EndColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(0)))));
      this.chartSignal.Walls.Left.Brush.Gradient.MiddleColor = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Walls.Left.Brush.Gradient.SigmaFocus = 0F;
      this.chartSignal.Walls.Left.Brush.Gradient.SigmaScale = 0F;
      this.chartSignal.Walls.Left.Brush.Gradient.StartColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      this.chartSignal.Walls.Left.Visible = false;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chartSignal.Walls.Right.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      // 
      // 
      // 
      this.chartSignal.Walls.Right.Brush.Gradient.EndColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(0)))));
      this.chartSignal.Walls.Right.Brush.Gradient.MiddleColor = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))), ((int)(((byte)(0)))));
      this.chartSignal.Walls.Right.Brush.Gradient.SigmaFocus = 0F;
      this.chartSignal.Walls.Right.Brush.Gradient.SigmaScale = 0F;
      this.chartSignal.Walls.Right.Brush.Gradient.StartColor = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      // 
      // cursorSignal
      // 
      this.cursorSignal.FollowMouse = true;
      // 
      // 
      // 
      this.cursorSignal.Pen.Style = System.Drawing.Drawing2D.DashStyle.Dash;
      this.cursorSignal.Style = Steema.TeeChart.Tools.CursorToolStyles.Vertical;
      // 
      // btParameters
      // 
      this.btParameters.Dock = System.Windows.Forms.DockStyle.Right;
      this.btParameters.Location = new System.Drawing.Point(271, 0);
      this.btParameters.Name = "btParameters";
      this.btParameters.Size = new System.Drawing.Size(22, 67);
      this.btParameters.TabIndex = 0;
      this.btParameters.Text = ">";
      this.btParameters.UseVisualStyleBackColor = true;
      this.btParameters.Click += new System.EventHandler(this.btParameters_Click);
      // 
      // tbComment
      // 
      this.tbComment.BackColor = System.Drawing.SystemColors.Info;
      this.tbComment.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.tbComment.Dock = System.Windows.Forms.DockStyle.Bottom;
      this.tbComment.Location = new System.Drawing.Point(0, 208);
      this.tbComment.Name = "tbComment";
      this.tbComment.Size = new System.Drawing.Size(295, 20);
      this.tbComment.TabIndex = 2;
      this.tbComment.KeyDown += new System.Windows.Forms.KeyEventHandler(this.tbComment_KeyDown);
      // 
      // imgVisualizers
      // 
      this.imgVisualizers.ColorDepth = System.Windows.Forms.ColorDepth.Depth8Bit;
      this.imgVisualizers.ImageSize = new System.Drawing.Size(16, 16);
      this.imgVisualizers.TransparentColor = System.Drawing.Color.Transparent;
      // 
      // scMain
      // 
      this.scMain.Dock = System.Windows.Forms.DockStyle.Fill;
      this.scMain.Location = new System.Drawing.Point(0, 0);
      this.scMain.Name = "scMain";
      // 
      // scMain.Panel1
      // 
      this.scMain.Panel1.Controls.Add(this.panelViews);
      this.scMain.Panel1.Controls.Add(panelLogger);
      // 
      // scMain.Panel2
      // 
      this.scMain.Panel2.Controls.Add(this.scAcsSeries);
      this.scMain.Size = new System.Drawing.Size(944, 682);
      this.scMain.SplitterDistance = 645;
      this.scMain.TabIndex = 0;
      this.scMain.TabStop = false;
      // 
      // panelVisList
      // 
      this.panelViews.AutoScroll = true;
      this.panelViews.AutoSize = true;
      this.panelViews.Dock = System.Windows.Forms.DockStyle.Fill;
      this.panelViews.Location = new System.Drawing.Point(0, 0);
      this.panelViews.Margin = new System.Windows.Forms.Padding(0);
      this.panelViews.Name = "panelVisList";
      this.panelViews.Size = new System.Drawing.Size(645, 656);
      this.panelViews.TabIndex = 2;
      // 
      // scAcsSeries
      // 
      this.scAcsSeries.BackColor = System.Drawing.SystemColors.Info;
      this.scAcsSeries.Dock = System.Windows.Forms.DockStyle.Fill;
      this.scAcsSeries.Location = new System.Drawing.Point(0, 0);
      this.scAcsSeries.Name = "scAcsSeries";
      this.scAcsSeries.Orientation = System.Windows.Forms.Orientation.Horizontal;
      // 
      // scAcsSeries.Panel1
      // 
      this.scAcsSeries.Panel1.BackColor = System.Drawing.SystemColors.Info;
      this.scAcsSeries.Panel1.Controls.Add(this.panelAcsSeries);
      // 
      // scAcsSeries.Panel2
      // 
      this.scAcsSeries.Panel2.Controls.Add(this.scVisualizers);
      this.scAcsSeries.Size = new System.Drawing.Size(295, 682);
      this.scAcsSeries.SplitterDistance = 297;
      this.scAcsSeries.TabIndex = 0;
      this.scAcsSeries.TabStop = false;
      // 
      // panelAcsSeries
      // 
      this.panelAcsSeries.BackColor = System.Drawing.SystemColors.Info;
      this.panelAcsSeries.Controls.Add(panelAcsSeriesPadding);
      this.panelAcsSeries.Controls.Add(this.tbComment);
      this.panelAcsSeries.Controls.Add(panelParameters);
      this.panelAcsSeries.Controls.Add(this.panelAcsSeriesTitle);
      this.panelAcsSeries.Dock = System.Windows.Forms.DockStyle.Fill;
      this.panelAcsSeries.Location = new System.Drawing.Point(0, 0);
      this.panelAcsSeries.Name = "panelAcsSeries";
      this.panelAcsSeries.Size = new System.Drawing.Size(295, 297);
      this.panelAcsSeries.TabIndex = 6;
      // 
      // panelAcsSeriesTitle
      // 
      this.panelAcsSeriesTitle.BackColor = System.Drawing.SystemColors.Control;
      this.panelAcsSeriesTitle.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelAcsSeriesTitle.Controls.Add(this.btTxtExport);
      this.panelAcsSeriesTitle.Controls.Add(this.labelAcsSeriesTitle);
      this.panelAcsSeriesTitle.Controls.Add(this.chbCheckedAll);
      this.panelAcsSeriesTitle.Controls.Add(this.btAcsSeriesInfo);
      this.panelAcsSeriesTitle.Controls.Add(this.btRemoveAcsSeries);
      this.panelAcsSeriesTitle.Dock = System.Windows.Forms.DockStyle.Top;
      this.panelAcsSeriesTitle.Location = new System.Drawing.Point(0, 0);
      this.panelAcsSeriesTitle.Name = "panelAcsSeriesTitle";
      this.panelAcsSeriesTitle.Size = new System.Drawing.Size(295, 25);
      this.panelAcsSeriesTitle.TabIndex = 1;
      // 
      // btTxtExport
      // 
      this.btTxtExport.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
      this.btTxtExport.ImageKey = "Save.png";
      this.btTxtExport.ImageList = this.imgButtons;
      this.btTxtExport.Location = new System.Drawing.Point(157, 0);
      this.btTxtExport.Name = "btTxtExport";
      this.btTxtExport.Size = new System.Drawing.Size(40, 23);
      this.btTxtExport.TabIndex = 3;
      this.toolTip.SetToolTip(this.btTxtExport, "Сохранить как текст");
      // 
      // imgButtons
      // 
      this.imgButtons.ImageStream = ((System.Windows.Forms.ImageListStreamer)(resources.GetObject("imgButtons.ImageStream")));
      this.imgButtons.TransparentColor = System.Drawing.Color.White;
      this.imgButtons.Images.SetKeyName(0, "info.png");
      this.imgButtons.Images.SetKeyName(1, "DeleteRed.png");
      this.imgButtons.Images.SetKeyName(2, "package_settings_.png");
      this.imgButtons.Images.SetKeyName(3, "start.png");
      this.imgButtons.Images.SetKeyName(4, "Select.png");
      this.imgButtons.Images.SetKeyName(5, "Save.png");
      // 
      // labelAcsSeriesTitle
      // 
      this.labelAcsSeriesTitle.AutoSize = true;
      this.labelAcsSeriesTitle.Location = new System.Drawing.Point(24, 5);
      this.labelAcsSeriesTitle.Name = "labelAcsSeriesTitle";
      this.labelAcsSeriesTitle.Size = new System.Drawing.Size(54, 13);
      this.labelAcsSeriesTitle.TabIndex = 2;
      this.labelAcsSeriesTitle.Text = "Акустики";
      // 
      // chbCheckedAll
      // 
      this.chbCheckedAll.AutoSize = true;
      this.chbCheckedAll.Location = new System.Drawing.Point(5, 5);
      this.chbCheckedAll.Name = "chbCheckedAll";
      this.chbCheckedAll.Size = new System.Drawing.Size(15, 14);
      this.chbCheckedAll.TabIndex = 0;
      this.toolTip.SetToolTip(this.chbCheckedAll, "Отметить все");
      this.chbCheckedAll.UseVisualStyleBackColor = true;
      this.chbCheckedAll.CheckedChanged += new System.EventHandler(this.chbCheckAll_CheckedChanged);
      // 
      // btAcsSeriesInfo
      // 
      this.btAcsSeriesInfo.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
      this.btAcsSeriesInfo.ImageKey = "info.png";
      this.btAcsSeriesInfo.ImageList = this.imgButtons;
      this.btAcsSeriesInfo.Location = new System.Drawing.Point(204, 0);
      this.btAcsSeriesInfo.Name = "btAcsSeriesInfo";
      this.btAcsSeriesInfo.Size = new System.Drawing.Size(40, 23);
      this.btAcsSeriesInfo.TabIndex = 4;
      this.toolTip.SetToolTip(this.btAcsSeriesInfo, "Информация");
      // 
      // btRemoveAcsSeries
      // 
      this.btRemoveAcsSeries.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
      this.btRemoveAcsSeries.ImageKey = "DeleteRed.png";
      this.btRemoveAcsSeries.ImageList = this.imgButtons;
      this.btRemoveAcsSeries.Location = new System.Drawing.Point(250, 0);
      this.btRemoveAcsSeries.Name = "btRemoveAcsSeries";
      this.btRemoveAcsSeries.Size = new System.Drawing.Size(40, 23);
      this.btRemoveAcsSeries.TabIndex = 5;
      this.toolTip.SetToolTip(this.btRemoveAcsSeries, "Удалить");
      // 
      // scVisualizers
      // 
      this.scVisualizers.Dock = System.Windows.Forms.DockStyle.Fill;
      this.scVisualizers.Location = new System.Drawing.Point(0, 0);
      this.scVisualizers.Name = "scVisualizers";
      this.scVisualizers.Orientation = System.Windows.Forms.Orientation.Horizontal;
      // 
      // scVisualizers.Panel1
      // 
      this.scVisualizers.Panel1.BackColor = System.Drawing.SystemColors.Info;
      this.scVisualizers.Panel1.Controls.Add(this.panelVisualizers);
      // 
      // scVisualizers.Panel2
      // 
      this.scVisualizers.Panel2.Controls.Add(this.scDsp);
      this.scVisualizers.Size = new System.Drawing.Size(295, 381);
      this.scVisualizers.SplitterDistance = 92;
      this.scVisualizers.TabIndex = 1;
      this.scVisualizers.TabStop = false;
      // 
      // panelVisualizers
      // 
      this.panelVisualizers.BackColor = System.Drawing.SystemColors.Info;
      this.panelVisualizers.Controls.Add(this.panelVisualizersPadding);
      this.panelVisualizers.Controls.Add(this.panelVisualizersTitle);
      this.panelVisualizers.Dock = System.Windows.Forms.DockStyle.Fill;
      this.panelVisualizers.Location = new System.Drawing.Point(0, 0);
      this.panelVisualizers.Name = "panelVisualizers";
      this.panelVisualizers.Size = new System.Drawing.Size(295, 92);
      this.panelVisualizers.TabIndex = 7;
      // 
      // panelVisualizersPadding
      // 
      this.panelVisualizersPadding.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelVisualizersPadding.Controls.Add(this.lvVisualizers);
      this.panelVisualizersPadding.Dock = System.Windows.Forms.DockStyle.Fill;
      this.panelVisualizersPadding.Location = new System.Drawing.Point(0, 25);
      this.panelVisualizersPadding.Name = "panelVisualizersPadding";
      this.panelVisualizersPadding.Padding = new System.Windows.Forms.Padding(5, 0, 0, 0);
      this.panelVisualizersPadding.Size = new System.Drawing.Size(295, 67);
      this.panelVisualizersPadding.TabIndex = 0;
      // 
      // lvVisualizers
      // 
      this.lvVisualizers.BackColor = System.Drawing.SystemColors.Info;
      this.lvVisualizers.BorderStyle = System.Windows.Forms.BorderStyle.None;
      this.lvVisualizers.CheckBoxes = true;
      this.lvVisualizers.Dock = System.Windows.Forms.DockStyle.Fill;
      this.lvVisualizers.Location = new System.Drawing.Point(5, 0);
      this.lvVisualizers.Name = "lvVisualizers";
      this.lvVisualizers.ShowItemToolTips = true;
      this.lvVisualizers.Size = new System.Drawing.Size(288, 65);
      this.lvVisualizers.SmallImageList = this.imgVisualizers;
      this.lvVisualizers.Sorting = System.Windows.Forms.SortOrder.Ascending;
      this.lvVisualizers.TabIndex = 0;
      this.lvVisualizers.UseCompatibleStateImageBehavior = false;
      this.lvVisualizers.View = System.Windows.Forms.View.List;
      this.lvVisualizers.SelectedIndexChanged += new System.EventHandler(this.lvVisualizers_SelectedIndexChanged);
      this.lvVisualizers.KeyDown += new System.Windows.Forms.KeyEventHandler(this.lvVisualizers_KeyDown);
      // 
      // panelVisualizersTitle
      // 
      this.panelVisualizersTitle.BackColor = System.Drawing.SystemColors.Control;
      this.panelVisualizersTitle.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelVisualizersTitle.Controls.Add(this.btCloseAllVisualizers);
      this.panelVisualizersTitle.Controls.Add(this.btOpenFromAcsTypes);
      this.panelVisualizersTitle.Controls.Add(this.labelVisualizers);
      this.panelVisualizersTitle.Dock = System.Windows.Forms.DockStyle.Top;
      this.panelVisualizersTitle.Location = new System.Drawing.Point(0, 0);
      this.panelVisualizersTitle.Name = "panelVisualizersTitle";
      this.panelVisualizersTitle.Size = new System.Drawing.Size(295, 25);
      this.panelVisualizersTitle.TabIndex = 0;
      // 
      // btCloseAllVisualizers
      // 
      this.btCloseAllVisualizers.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
      this.btCloseAllVisualizers.ImageKey = "DeleteRed.png";
      this.btCloseAllVisualizers.ImageList = this.imgButtons;
      this.btCloseAllVisualizers.Location = new System.Drawing.Point(250, 0);
      this.btCloseAllVisualizers.Name = "btCloseAllVisualizers";
      this.btCloseAllVisualizers.Size = new System.Drawing.Size(40, 23);
      this.btCloseAllVisualizers.TabIndex = 7;
      this.toolTip.SetToolTip(this.btCloseAllVisualizers, "Удалить");
      this.btCloseAllVisualizers.Click += new System.EventHandler(this.btCloseAllVisualizers_Click);
      // 
      // btOpenFromAcsTypes
      // 
      this.btOpenFromAcsTypes.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
      this.btOpenFromAcsTypes.ImageKey = "Select.png";
      this.btOpenFromAcsTypes.ImageList = this.imgButtons;
      this.btOpenFromAcsTypes.Location = new System.Drawing.Point(204, 0);
      this.btOpenFromAcsTypes.Name = "btOpenFromAcsTypes";
      this.btOpenFromAcsTypes.Size = new System.Drawing.Size(40, 23);
      this.btOpenFromAcsTypes.TabIndex = 6;
      this.toolTip.SetToolTip(this.btOpenFromAcsTypes, "Открыть типовое отображение");
      this.btOpenFromAcsTypes.UseVisualStyleBackColor = true;
      // 
      // labelVisualizers
      // 
      this.labelVisualizers.AutoSize = true;
      this.labelVisualizers.Location = new System.Drawing.Point(6, 5);
      this.labelVisualizers.Name = "labelVisualizers";
      this.labelVisualizers.Size = new System.Drawing.Size(76, 13);
      this.labelVisualizers.TabIndex = 0;
      this.labelVisualizers.Text = "Отображение";
      // 
      // scDsp
      // 
      this.scDsp.Dock = System.Windows.Forms.DockStyle.Fill;
      this.scDsp.Location = new System.Drawing.Point(0, 0);
      this.scDsp.Name = "scDsp";
      this.scDsp.Orientation = System.Windows.Forms.Orientation.Horizontal;
      // 
      // scDsp.Panel1
      // 
      this.scDsp.Panel1.BackColor = System.Drawing.SystemColors.Info;
      this.scDsp.Panel1.Controls.Add(this.panelDsp);
      // 
      // scDsp.Panel2
      // 
      this.scDsp.Panel2.BackColor = System.Drawing.SystemColors.Info;
      this.scDsp.Panel2.Controls.Add(this.panelActions);
      this.scDsp.Size = new System.Drawing.Size(295, 285);
      this.scDsp.SplitterDistance = 180;
      this.scDsp.TabIndex = 5;
      this.scDsp.TabStop = false;
      // 
      // panelDsp
      // 
      this.panelDsp.Controls.Add(this.lvDsp);
      this.panelDsp.Controls.Add(this.panelDspTitle);
      this.panelDsp.Dock = System.Windows.Forms.DockStyle.Fill;
      this.panelDsp.Location = new System.Drawing.Point(0, 0);
      this.panelDsp.Name = "panelDsp";
      this.panelDsp.Size = new System.Drawing.Size(295, 180);
      this.panelDsp.TabIndex = 8;
      // 
      // lvDsp
      // 
      this.lvDsp.BackColor = System.Drawing.SystemColors.Info;
      this.lvDsp.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.lvDsp.Dock = System.Windows.Forms.DockStyle.Fill;
      this.lvDsp.HideSelection = false;
      this.lvDsp.LargeImageList = this.imgProcessors;
      this.lvDsp.Location = new System.Drawing.Point(0, 25);
      this.lvDsp.MultiSelect = false;
      this.lvDsp.Name = "lvDsp";
      this.lvDsp.ShowItemToolTips = true;
      this.lvDsp.Size = new System.Drawing.Size(295, 155);
      this.lvDsp.SmallImageList = this.imgProcessors;
      this.lvDsp.TabIndex = 2;
      this.lvDsp.TileSize = new System.Drawing.Size(184, 25);
      this.lvDsp.UseCompatibleStateImageBehavior = false;
      this.lvDsp.View = System.Windows.Forms.View.Tile;
      this.lvDsp.SelectedIndexChanged += new System.EventHandler(this.lvDsp_SelectedIndexChanged);
      this.lvDsp.KeyDown += new System.Windows.Forms.KeyEventHandler(this.lvDsp_KeyDown);
      // 
      // imgProcessors
      // 
      this.imgProcessors.ColorDepth = System.Windows.Forms.ColorDepth.Depth8Bit;
      this.imgProcessors.ImageSize = new System.Drawing.Size(16, 16);
      this.imgProcessors.TransparentColor = System.Drawing.Color.Transparent;
      // 
      // panelDspTitle
      // 
      this.panelDspTitle.BackColor = System.Drawing.SystemColors.Control;
      this.panelDspTitle.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelDspTitle.Controls.Add(this.btStartDsp);
      this.panelDspTitle.Controls.Add(this.labelDsp);
      this.panelDspTitle.Controls.Add(this.btConfigDspList);
      this.panelDspTitle.Dock = System.Windows.Forms.DockStyle.Top;
      this.panelDspTitle.Location = new System.Drawing.Point(0, 0);
      this.panelDspTitle.Name = "panelDspTitle";
      this.panelDspTitle.Size = new System.Drawing.Size(295, 25);
      this.panelDspTitle.TabIndex = 1;
      // 
      // btStartDsp
      // 
      this.btStartDsp.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
      this.btStartDsp.ImageKey = "start.png";
      this.btStartDsp.ImageList = this.imgButtons;
      this.btStartDsp.Location = new System.Drawing.Point(204, 0);
      this.btStartDsp.Name = "btStartDsp";
      this.btStartDsp.Size = new System.Drawing.Size(40, 23);
      this.btStartDsp.TabIndex = 5;
      this.toolTip.SetToolTip(this.btStartDsp, "Запустить обработку");
      this.btStartDsp.UseVisualStyleBackColor = true;
      // 
      // labelDsp
      // 
      this.labelDsp.AutoSize = true;
      this.labelDsp.Location = new System.Drawing.Point(6, 5);
      this.labelDsp.Name = "labelDsp";
      this.labelDsp.Size = new System.Drawing.Size(62, 13);
      this.labelDsp.TabIndex = 4;
      this.labelDsp.Text = "Обработка";
      // 
      // btConfigDspList
      // 
      this.btConfigDspList.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
      this.btConfigDspList.ImageKey = "package_settings_.png";
      this.btConfigDspList.ImageList = this.imgButtons;
      this.btConfigDspList.Location = new System.Drawing.Point(250, 0);
      this.btConfigDspList.Name = "btConfigDspList";
      this.btConfigDspList.Size = new System.Drawing.Size(40, 23);
      this.btConfigDspList.TabIndex = 6;
      this.toolTip.SetToolTip(this.btConfigDspList, "Настроить");
      this.btConfigDspList.UseVisualStyleBackColor = true;
      // 
      // panelActions
      // 
      this.panelActions.BackColor = System.Drawing.SystemColors.Info;
      this.panelActions.Controls.Add(this.lvActions);
      this.panelActions.Controls.Add(this.panelActionsTitle);
      this.panelActions.Dock = System.Windows.Forms.DockStyle.Fill;
      this.panelActions.Location = new System.Drawing.Point(0, 0);
      this.panelActions.Name = "panelActions";
      this.panelActions.Size = new System.Drawing.Size(295, 101);
      this.panelActions.TabIndex = 9;
      // 
      // lvActions
      // 
      this.lvActions.BackColor = System.Drawing.SystemColors.Info;
      this.lvActions.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.lvActions.Dock = System.Windows.Forms.DockStyle.Fill;
      this.lvActions.LabelWrap = false;
      this.lvActions.LargeImageList = this.imgActions;
      this.lvActions.Location = new System.Drawing.Point(0, 25);
      this.lvActions.MultiSelect = false;
      this.lvActions.Name = "lvActions";
      this.lvActions.ShowItemToolTips = true;
      this.lvActions.Size = new System.Drawing.Size(295, 76);
      this.lvActions.SmallImageList = this.imgActions;
      this.lvActions.TabIndex = 3;
      this.lvActions.TileSize = new System.Drawing.Size(235, 25);
      this.lvActions.UseCompatibleStateImageBehavior = false;
      this.lvActions.View = System.Windows.Forms.View.Tile;
      this.lvActions.KeyDown += new System.Windows.Forms.KeyEventHandler(this.lvActions_KeyDown);
      // 
      // imgActions
      // 
      this.imgActions.ImageStream = ((System.Windows.Forms.ImageListStreamer)(resources.GetObject("imgActions.ImageStream")));
      this.imgActions.TransparentColor = System.Drawing.Color.White;
      this.imgActions.Images.SetKeyName(0, "error.png");
      this.imgActions.Images.SetKeyName(1, "vote.png");
      // 
      // panelActionsTitle
      // 
      this.panelActionsTitle.BackColor = System.Drawing.SystemColors.Control;
      this.panelActionsTitle.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelActionsTitle.Controls.Add(this.btProcSettings);
      this.panelActionsTitle.Controls.Add(this.btCancelActions);
      this.panelActionsTitle.Controls.Add(this.labelActions);
      this.panelActionsTitle.Dock = System.Windows.Forms.DockStyle.Top;
      this.panelActionsTitle.Location = new System.Drawing.Point(0, 0);
      this.panelActionsTitle.Name = "panelActionsTitle";
      this.panelActionsTitle.Size = new System.Drawing.Size(295, 25);
      this.panelActionsTitle.TabIndex = 2;
      // 
      // btProcSettings
      // 
      this.btProcSettings.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
      this.btProcSettings.ImageKey = "package_settings_.png";
      this.btProcSettings.ImageList = this.imgButtons;
      this.btProcSettings.Location = new System.Drawing.Point(204, 0);
      this.btProcSettings.Name = "btProcSettings";
      this.btProcSettings.Size = new System.Drawing.Size(40, 23);
      this.btProcSettings.TabIndex = 5;
      this.toolTip.SetToolTip(this.btProcSettings, "Настроить");
      this.btProcSettings.UseVisualStyleBackColor = true;
      // 
      // btCancelActions
      // 
      this.btCancelActions.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
      this.btCancelActions.ImageKey = "DeleteRed.png";
      this.btCancelActions.ImageList = this.imgButtons;
      this.btCancelActions.Location = new System.Drawing.Point(250, 0);
      this.btCancelActions.Name = "btCancelActions";
      this.btCancelActions.Size = new System.Drawing.Size(40, 23);
      this.btCancelActions.TabIndex = 6;
      this.toolTip.SetToolTip(this.btCancelActions, "Очистить");
      this.btCancelActions.UseVisualStyleBackColor = true;
      // 
      // labelActions
      // 
      this.labelActions.AutoSize = true;
      this.labelActions.Location = new System.Drawing.Point(6, 5);
      this.labelActions.Name = "labelActions";
      this.labelActions.Size = new System.Drawing.Size(61, 13);
      this.labelActions.TabIndex = 4;
      this.labelActions.Text = "Состояние";
      // 
      // CalculationForm
      // 
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.ClientSize = new System.Drawing.Size(944, 682);
      this.Controls.Add(this.scMain);
      this.DoubleBuffered = true;
      this.Icon = ((System.Drawing.Icon)(resources.GetObject("$this.Icon")));
      this.KeyPreview = true;
      this.MinimumSize = new System.Drawing.Size(800, 600);
      this.Name = "CalculationForm";
      this.Text = "Расчеты";
      this.WindowState = System.Windows.Forms.FormWindowState.Maximized;
      panelLogger.ResumeLayout(false);
      panelLogger.PerformLayout();
      panelAcsSeriesPadding.ResumeLayout(false);
      panelParameters.ResumeLayout(false);
      this.panelScalar.ResumeLayout(false);
      splitParameters.Panel1.ResumeLayout(false);
      splitParameters.Panel1.PerformLayout();
      splitParameters.Panel2.ResumeLayout(false);
      splitParameters.Panel2.PerformLayout();
      ((System.ComponentModel.ISupportInitialize)(splitParameters)).EndInit();
      splitParameters.ResumeLayout(false);
      this.scMain.Panel1.ResumeLayout(false);
      this.scMain.Panel1.PerformLayout();
      this.scMain.Panel2.ResumeLayout(false);
      ((System.ComponentModel.ISupportInitialize)(this.scMain)).EndInit();
      this.scMain.ResumeLayout(false);
      this.scAcsSeries.Panel1.ResumeLayout(false);
      this.scAcsSeries.Panel2.ResumeLayout(false);
      ((System.ComponentModel.ISupportInitialize)(this.scAcsSeries)).EndInit();
      this.scAcsSeries.ResumeLayout(false);
      this.panelAcsSeries.ResumeLayout(false);
      this.panelAcsSeries.PerformLayout();
      this.panelAcsSeriesTitle.ResumeLayout(false);
      this.panelAcsSeriesTitle.PerformLayout();
      this.scVisualizers.Panel1.ResumeLayout(false);
      this.scVisualizers.Panel2.ResumeLayout(false);
      ((System.ComponentModel.ISupportInitialize)(this.scVisualizers)).EndInit();
      this.scVisualizers.ResumeLayout(false);
      this.panelVisualizers.ResumeLayout(false);
      this.panelVisualizersPadding.ResumeLayout(false);
      this.panelVisualizersTitle.ResumeLayout(false);
      this.panelVisualizersTitle.PerformLayout();
      this.scDsp.Panel1.ResumeLayout(false);
      this.scDsp.Panel2.ResumeLayout(false);
      ((System.ComponentModel.ISupportInitialize)(this.scDsp)).EndInit();
      this.scDsp.ResumeLayout(false);
      this.panelDsp.ResumeLayout(false);
      this.panelDspTitle.ResumeLayout(false);
      this.panelDspTitle.PerformLayout();
      this.panelActions.ResumeLayout(false);
      this.panelActionsTitle.ResumeLayout(false);
      this.panelActionsTitle.PerformLayout();
      this.ResumeLayout(false);

        }

        #endregion

        private System.Windows.Forms.SplitContainer scMain;
        private System.Windows.Forms.SplitContainer scAcsSeries;
        private System.Windows.Forms.ListView lvAcsSeries;
        private System.Windows.Forms.ImageList imgMain;
        private System.Windows.Forms.SplitContainer scVisualizers;
        private Steema.TeeChart.TChart chartSignal;
        private Steema.TeeChart.Tools.CursorTool cursorSignal;
        private System.Windows.Forms.ImageList imgVisualizers;
        private System.Windows.Forms.Label labelExcess;
        private System.Windows.Forms.Label labelPeakFactor;
        private System.Windows.Forms.Label labelRms;
        private System.Windows.Forms.Label labelExpectedValue;
        private System.Windows.Forms.ImageList imgProcessors;
        //private System.Windows.Forms.TabControl tabVisualizers;
        private System.Windows.Forms.TextBox tbLogger;
        private System.Windows.Forms.Label labelDate;
        private System.Windows.Forms.ImageList imgActions;
        private System.Windows.Forms.Label labelLength;
        private System.Windows.Forms.Button btRemoveAcsSeries;
        private System.Windows.Forms.ToolTip toolTip;
        private System.Windows.Forms.TextBox tbComment;
        private System.Windows.Forms.Label labelNumAvg;
        private System.Windows.Forms.Label labelUnit;
        private System.Windows.Forms.CheckBox chbCheckedAll;
        private System.Windows.Forms.Button btAcsSeriesInfo;
        private System.Windows.Forms.ImageList imgButtons;
        private System.Windows.Forms.Button btParameters;
        private System.Windows.Forms.SplitContainer scDsp;
        private System.Windows.Forms.Panel panelVisualizersPadding;
        private System.Windows.Forms.ListView lvVisualizers;
        private System.Windows.Forms.Panel panelAcsSeries;
        private System.Windows.Forms.Panel panelAcsSeriesTitle;
        private System.Windows.Forms.Label labelAcsSeriesTitle;
        private System.Windows.Forms.Panel panelVisualizers;
        private System.Windows.Forms.Panel panelVisualizersTitle;
        private System.Windows.Forms.Panel panelActions;
        private System.Windows.Forms.ListView lvActions;
        private System.Windows.Forms.Panel panelActionsTitle;
        private System.Windows.Forms.Button btProcSettings;
        private System.Windows.Forms.Button btCancelActions;
        private System.Windows.Forms.Label labelActions;
        private System.Windows.Forms.Panel panelDsp;
        private System.Windows.Forms.ListView lvDsp;
        private System.Windows.Forms.Panel panelDspTitle;
        private System.Windows.Forms.Label labelDsp;
        private System.Windows.Forms.Button btConfigDspList;
        private System.Windows.Forms.Label labelVisualizers;
        private System.Windows.Forms.Panel panelScalar;
        private System.Windows.Forms.Button btStartDsp;
        private System.Windows.Forms.Panel panelViews;
        private System.Windows.Forms.Button btOpenFromAcsTypes;
        private System.Windows.Forms.Button btCloseAllVisualizers;
        private System.Windows.Forms.Label labelExpValueCaption;
        private System.Windows.Forms.Label labelRmsCaption;
        private System.Windows.Forms.Label labelExcessCaption;
        private System.Windows.Forms.Label labelPeakFactorCaption;
        private System.Windows.Forms.ColumnHeader colAcsSeries;
        private System.Windows.Forms.Button btTxtExport;
    }
}