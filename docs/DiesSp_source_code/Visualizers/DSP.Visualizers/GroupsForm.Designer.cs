namespace DSP.Visualizers
{
    partial class GroupsForm
    {
        /// <summary>
        /// Required designer variable.
        /// </summary>
        private System.ComponentModel.IContainer components = null;

        /// <summary>
        /// Clean up any resources being used.
        /// </summary>
        /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
        protected override void Dispose(bool disposing)
        {
            if (disposing && (components != null))
            {
                components.Dispose();
            }
            base.Dispose(disposing);
        }

        #region Windows Form Designer generated code

        /// <summary>
        /// Required method for Designer support - do not modify
        /// the contents of this method with the code editor.
        /// </summary>
        private void InitializeComponent()
        {
          this.components = new System.ComponentModel.Container();
          System.ComponentModel.ComponentResourceManager resources = new System.ComponentModel.ComponentResourceManager(typeof(GroupsForm));
          System.Windows.Forms.Label labelFreqTo;
          System.Windows.Forms.Label labelTimeTo;
          System.Windows.Forms.Label labelTime;
          System.Windows.Forms.Label labelFreq;
          this.colSeries = ((System.Windows.Forms.ColumnHeader)(new System.Windows.Forms.ColumnHeader()));
          this.colPoint = ((System.Windows.Forms.ColumnHeader)(new System.Windows.Forms.ColumnHeader()));
          this.chbFixWindow = new System.Windows.Forms.CheckBox();
          this.numTimeTo = new System.Windows.Forms.NumericUpDown();
          this.numFreqFrom = new System.Windows.Forms.NumericUpDown();
          this.numFreqTo = new System.Windows.Forms.NumericUpDown();
          this.numTimeFrom = new System.Windows.Forms.NumericUpDown();
          this.panelSettings = new System.Windows.Forms.Panel();
          this.cbViewType = new System.Windows.Forms.ComboBox();
          this.timerAddition = new System.Windows.Forms.Timer(this.components);
          labelFreqTo = new System.Windows.Forms.Label();
          labelTimeTo = new System.Windows.Forms.Label();
          labelTime = new System.Windows.Forms.Label();
          labelFreq = new System.Windows.Forms.Label();
          this.panelMain.SuspendLayout();
          this.panelAcsSeriesList.SuspendLayout();
          ((System.ComponentModel.ISupportInitialize)(this.numTimeTo)).BeginInit();
          ((System.ComponentModel.ISupportInitialize)(this.numFreqFrom)).BeginInit();
          ((System.ComponentModel.ISupportInitialize)(this.numFreqTo)).BeginInit();
          ((System.ComponentModel.ISupportInitialize)(this.numTimeFrom)).BeginInit();
          this.panelSettings.SuspendLayout();
          this.SuspendLayout();
          // 
          // labelTitle
          // 
          this.labelTitle.Size = new System.Drawing.Size(94, 15);
          this.labelTitle.Text = "Группа акустик";
          // 
          // panelMain
          // 
          this.panelMain.Controls.Add(this.panelSettings);
          this.panelMain.Controls.SetChildIndex(this.chartResult, 0);
          this.panelMain.Controls.SetChildIndex(this.panelTools, 0);
          this.panelMain.Controls.SetChildIndex(this.panelAcsSeriesList, 0);
          this.panelMain.Controls.SetChildIndex(this.panelSettings, 0);
          // 
          // btSettings
          // 
          this.chbSettings.Click += new System.EventHandler(this.btSettings_Click);
          // 
          // imgColors
          // 
          this.imgColors.ImageStream = ((System.Windows.Forms.ImageListStreamer)(resources.GetObject("imgColors.ImageStream")));
          this.imgColors.Images.SetKeyName(0, "");
          this.imgColors.Images.SetKeyName(1, "");
          this.imgColors.Images.SetKeyName(2, "");
          this.imgColors.Images.SetKeyName(3, "");
          this.imgColors.Images.SetKeyName(4, "");
          // 
          // labelFreqTo
          // 
          labelFreqTo.AutoSize = true;
          labelFreqTo.Location = new System.Drawing.Point(65, 63);
          labelFreqTo.Name = "labelFreqTo";
          labelFreqTo.Size = new System.Drawing.Size(19, 13);
          labelFreqTo.TabIndex = 8;
          labelFreqTo.Text = "до";
          // 
          // labelTimeTo
          // 
          labelTimeTo.AutoSize = true;
          labelTimeTo.Location = new System.Drawing.Point(65, 22);
          labelTimeTo.Name = "labelTimeTo";
          labelTimeTo.Size = new System.Drawing.Size(19, 13);
          labelTimeTo.TabIndex = 4;
          labelTimeTo.Text = "до";
          // 
          // labelTime
          // 
          labelTime.AutoSize = true;
          labelTime.Location = new System.Drawing.Point(42, 4);
          labelTime.Name = "labelTime";
          labelTime.Size = new System.Drawing.Size(66, 13);
          labelTime.TabIndex = 2;
          labelTime.Text = "Время [мс]:";
          // 
          // labelFreq
          // 
          labelFreq.AutoSize = true;
          labelFreq.Location = new System.Drawing.Point(39, 46);
          labelFreq.Name = "labelFreq";
          labelFreq.Size = new System.Drawing.Size(73, 13);
          labelFreq.TabIndex = 6;
          labelFreq.Text = "Частота [Гц]:";
          // 
          // chbFixWindow
          // 
          this.chbFixWindow.AutoSize = true;
          this.chbFixWindow.Location = new System.Drawing.Point(4, 87);
          this.chbFixWindow.Name = "chbFixWindow";
          this.chbFixWindow.Size = new System.Drawing.Size(136, 17);
          this.chbFixWindow.TabIndex = 15;
          this.chbFixWindow.Text = "Фиксированное окно";
          this.chbFixWindow.UseVisualStyleBackColor = true;
          this.chbFixWindow.CheckedChanged += new System.EventHandler(this.chbFixWindow_CheckedChanged);
          // 
          // numTimeTo
          // 
          this.numTimeTo.DecimalPlaces = 2;
          this.numTimeTo.Increment = new decimal(new int[] {
            5,
            0,
            0,
            65536});
          this.numTimeTo.Location = new System.Drawing.Point(86, 20);
          this.numTimeTo.Maximum = new decimal(new int[] {
            1410065408,
            2,
            0,
            0});
          this.numTimeTo.Minimum = new decimal(new int[] {
            5,
            0,
            0,
            65536});
          this.numTimeTo.Name = "numTimeTo";
          this.numTimeTo.Size = new System.Drawing.Size(60, 20);
          this.numTimeTo.TabIndex = 5;
          this.numTimeTo.Value = new decimal(new int[] {
            5,
            0,
            0,
            0});
          // 
          // numFreqFrom
          // 
          this.numFreqFrom.DecimalPlaces = 2;
          this.numFreqFrom.Location = new System.Drawing.Point(4, 61);
          this.numFreqFrom.Maximum = new decimal(new int[] {
            0,
            0,
            0,
            0});
          this.numFreqFrom.Name = "numFreqFrom";
          this.numFreqFrom.Size = new System.Drawing.Size(60, 20);
          this.numFreqFrom.TabIndex = 7;
          // 
          // numFreqTo
          // 
          this.numFreqTo.DecimalPlaces = 2;
          this.numFreqTo.Location = new System.Drawing.Point(86, 61);
          this.numFreqTo.Maximum = new decimal(new int[] {
            10000000,
            0,
            0,
            0});
          this.numFreqTo.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
          this.numFreqTo.Name = "numFreqTo";
          this.numFreqTo.Size = new System.Drawing.Size(60, 20);
          this.numFreqTo.TabIndex = 9;
          this.numFreqTo.Value = new decimal(new int[] {
            10,
            0,
            0,
            0});
          // 
          // numTimeFrom
          // 
          this.numTimeFrom.DecimalPlaces = 2;
          this.numTimeFrom.Increment = new decimal(new int[] {
            5,
            0,
            0,
            65536});
          this.numTimeFrom.Location = new System.Drawing.Point(4, 20);
          this.numTimeFrom.Maximum = new decimal(new int[] {
            0,
            0,
            0,
            0});
          this.numTimeFrom.Name = "numTimeFrom";
          this.numTimeFrom.Size = new System.Drawing.Size(60, 20);
          this.numTimeFrom.TabIndex = 3;
          // 
          // panelSettings
          // 
          this.panelSettings.BackColor = System.Drawing.SystemColors.InactiveCaption;
          this.panelSettings.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
          this.panelSettings.Controls.Add(this.cbViewType);
          this.panelSettings.Controls.Add(this.chbFixWindow);
          this.panelSettings.Controls.Add(labelTimeTo);
          this.panelSettings.Controls.Add(labelFreq);
          this.panelSettings.Controls.Add(labelTime);
          this.panelSettings.Controls.Add(labelFreqTo);
          this.panelSettings.Controls.Add(this.numTimeTo);
          this.panelSettings.Controls.Add(this.numTimeFrom);
          this.panelSettings.Controls.Add(this.numFreqTo);
          this.panelSettings.Controls.Add(this.numFreqFrom);
          this.panelSettings.Location = new System.Drawing.Point(0, 54);
          this.panelSettings.Name = "panelSettings";
          this.panelSettings.Size = new System.Drawing.Size(152, 138);
          this.panelSettings.TabIndex = 1;
          this.panelSettings.Visible = false;
          // 
          // cbViewType
          // 
          this.cbViewType.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
          this.cbViewType.FormattingEnabled = true;
          this.cbViewType.Location = new System.Drawing.Point(4, 110);
          this.cbViewType.Name = "cbViewType";
          this.cbViewType.Size = new System.Drawing.Size(142, 21);
          this.cbViewType.TabIndex = 16;
          this.cbViewType.SelectedIndexChanged += new System.EventHandler(this.cbViewType_SelectedIndexChanged);
          // 
          // GroupsForm
          // 
          this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
          this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
          this.ClientSize = new System.Drawing.Size(624, 202);
          this.Icon = ((System.Drawing.Icon)(resources.GetObject("$this.Icon")));
          this.Name = "GroupsForm";
          this.SizeGripStyle = System.Windows.Forms.SizeGripStyle.Hide;
          this.StartPosition = System.Windows.Forms.FormStartPosition.CenterScreen;
          this.Text = "Группа акустик";
          this.panelMain.ResumeLayout(false);
          this.panelAcsSeriesList.ResumeLayout(false);
          ((System.ComponentModel.ISupportInitialize)(this.numTimeTo)).EndInit();
          ((System.ComponentModel.ISupportInitialize)(this.numFreqFrom)).EndInit();
          ((System.ComponentModel.ISupportInitialize)(this.numFreqTo)).EndInit();
          ((System.ComponentModel.ISupportInitialize)(this.numTimeFrom)).EndInit();
          this.panelSettings.ResumeLayout(false);
          this.panelSettings.PerformLayout();
          this.ResumeLayout(false);

        }

        #endregion

        private System.Windows.Forms.NumericUpDown numFreqTo;
        private System.Windows.Forms.NumericUpDown numFreqFrom;
        private System.Windows.Forms.NumericUpDown numTimeTo;
        private System.Windows.Forms.NumericUpDown numTimeFrom;
        private System.Windows.Forms.Panel panelSettings;
        private System.Windows.Forms.Timer timerAddition;
        private System.Windows.Forms.ColumnHeader colSeries;
        private System.Windows.Forms.CheckBox chbFixWindow;
        private System.Windows.Forms.ComboBox cbViewType;
        private System.Windows.Forms.ColumnHeader colPoint;


    }
}